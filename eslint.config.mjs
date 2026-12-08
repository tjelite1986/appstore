// ESLint 9 flat config. Next 16 dropped `next lint`; `npm run lint` calls eslint directly.
import coreWebVitals from "eslint-config-next/core-web-vitals";
import typescript from "eslint-config-next/typescript";
import reactHooks from "eslint-plugin-react-hooks";

const config = [
  ...coreWebVitals,
  ...typescript,
  {
    // New in eslint-plugin-react-hooks 7 (React Compiler rules). The flagged
    // patterns (reset state when a dialog opens, latest-callback ref) predate
    // them and work without the compiler, which this app does not use. Kept
    // visible as warnings until those components are revisited.
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
    },
  },
  {
    // Plain Node CommonJS scripts run outside Next.
    files: ["scripts/**/*.cjs"],
    rules: { "@typescript-eslint/no-require-imports": "off" },
  },
  { ignores: [".next/", "node_modules/", "public/sw.js", "next-env.d.ts"] },
];

export default config;
