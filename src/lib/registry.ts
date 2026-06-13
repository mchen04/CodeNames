// Thin client-facing re-export of the shared game data registry so components
// import from one tidy place instead of deep relative paths.
export {
  BUILTIN_MODES,
  MODE_SUMMARIES,
  PACK_SUMMARIES,
  WORDPACKS,
  getMode,
  getModeOrDefault,
  getPack,
  buildWordPool,
} from "../../shared/builtins";
export { TOTAL_WORDS, MODE_COUNT, GENERATED_AT } from "../../shared/gamedata";
