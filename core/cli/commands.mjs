// Every `vedee` command by name. core/cli/vedee.mjs registers them (its own and those of the modules beside it) and
// runs the one asked for; a command that needs another calls it through here, wherever either is written.
export const commands = {};
