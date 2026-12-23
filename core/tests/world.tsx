// Test composition for `npm run test:render`: a 3D world (core/renderer/world.tsx) under a title, in two scenes that
// fade into each other. Each scene's picture is its own though one renderer draws both, a frame is the same whatever was
// drawn before it, and the words stay in the page, over the picture.
import React from "react";
import { AbsoluteFill, Sequence } from "remotion";
import { Title } from "../renderer/scenes/parts";
import { SceneContext, norm, useScene, type SceneSlot } from "../renderer/timing";
import * as THREE from "three";
import { defineWorld, World } from "../renderer/world";

const lit = (scene: THREE.Scene, colour: string) => {
  const lamp = new THREE.PointLight(colour, 60, 0, 1.6);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(512, 512);
  scene.add(lamp, new THREE.HemisphereLight("#6f86b5", "#20242c", 0.8));
  return lamp;
};

const blocks = defineWorld({
  build: ({ renderer, width, height }) => {
    renderer.shadowMap.enabled = true;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#16233c");
    const lamp = lit(scene, "#ffb066");
    const material = new THREE.MeshStandardMaterial({ color: "#8a7a58", roughness: 0.8 });
    for (let i = 0; i < 24; i++) {
      const block = new THREE.Mesh(new THREE.BoxGeometry(1, 1 + (i % 5) * 0.7, 1), material);
      block.position.set(i % 2 ? 1.7 : -1.7, 0, -i * 0.8);
      block.castShadow = block.receiveShadow = true;
      scene.add(block);
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 60), material);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.5;
    floor.receiveShadow = true;
    scene.add(floor);
    return { scene, lamp, camera: new THREE.PerspectiveCamera(55, width / height, 0.1, 60) };
  },
  draw: ({ scene, lamp, camera }, { renderer, time, duration, cue }) => {
    camera.position.set(0, 1.4, 5 - (6 * time) / duration);
    lamp.position.set(Math.sin(time * 2), 1.2 + (time >= cue("sáng") ? 0.6 : 0), camera.position.z - 3);
    renderer.render(scene, camera);
  },
});

const knot = defineWorld<{ scene: THREE.Scene; mesh: THREE.Mesh; camera: THREE.PerspectiveCamera }, { turns: number }>({
  build: async ({ renderer, width, height }) => {
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#e8d9b8");
    lit(scene, "#ffffff").position.set(2, 3, 4);
    const mesh = new THREE.Mesh(new THREE.TorusKnotGeometry(1, 0.32, 160, 24), new THREE.MeshPhongMaterial({ color: "#a5382c", shininess: 60 }));
    scene.add(mesh);
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 40);
    camera.position.z = 5.5;
    return { scene, mesh, camera };
  },
  draw: ({ scene, mesh, camera }, { renderer, time, props }) => {
    mesh.rotation.set(time * 0.4, time * props.turns, 0);
    renderer.render(scene, camera);
  },
});

const One: React.FC = () => {
  const { cue } = useScene();
  return (
    <>
      <World world={blocks} props={{}} />
      <Title y={300} size={84} p={1} at={cue("sáng")}>
        Đèn sáng ở cuối ngõ
      </Title>
    </>
  );
};

const slot = (id: string, from: number, duration: number): SceneSlot => ({ spec: { id, type: id, beats: [], props: {} }, from, duration, words: [{ w: "sáng", norm: norm("sáng"), start: 20, end: 26, highlight: false }] });

export const WorldTest: React.FC = () => (
  <AbsoluteFill style={{ background: "#000" }}>
    <Sequence durationInFrames={60}>
      <SceneContext.Provider value={slot("blocks", 0, 60)}>
        <One />
      </SceneContext.Provider>
    </Sequence>
    <Sequence from={40} durationInFrames={50}>
      <SceneContext.Provider value={slot("knot", 40, 50)}>
        <AbsoluteFill style={{ opacity: 0.5 }}>
          <World world={knot} props={{ turns: 1.5 }} />
        </AbsoluteFill>
      </SceneContext.Provider>
    </Sequence>
  </AbsoluteFill>
);
