import type { ReactNode } from "react";
import { LazyMotion, domAnimation, m, useReducedMotion } from "framer-motion";

export default function ArchivePage({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  return (
    <LazyMotion features={domAnimation}>
      <m.main
        id="main"
        tabIndex={-1}
        className="shell-body"
        initial={reduceMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.16 }}
      >
        {children}
      </m.main>
    </LazyMotion>
  );
}
