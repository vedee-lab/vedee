/* global Buffer */
// What every provider adapter shares (docs/plan/providers.md): the shape of a request and of its response, and the
// picture the vision probe shows. A request is what `ask()` receives:
//   { call, system, user, schema?, search?, effort?, images? }
// and a response is what it returns:
//   { text, data, urls, usage: { input, output, searches } }
// so a phase never knows which provider answered.
/** A 16×16 PNG of one red: the vision probe asks which colour it is. */
export const PROBE_RED_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGO4oCBFEmIY1TCqYfhqAAAg+AoQAHVwJwAAAABJRU5ErkJggg==", "base64");
