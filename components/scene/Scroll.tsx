"use client";

import { useEffect, type RefObject } from "react";
import Lenis from "lenis";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

interface Props {
  section: RefObject<HTMLElement | null>;
  progress: RefObject<number>;
  reduced: boolean;
}

export default function Scroll({ section, progress, reduced }: Props) {
  useEffect(() => {
    const host = section.current;
    if (!host) return;
    if (reduced) {
      progress.current = 0;
      return;
    }
    gsap.registerPlugin(ScrollTrigger);
    const lenis = new Lenis({
      autoRaf: false,
      smoothWheel: true,
      lerp: 0.092,
      syncTouch: false,
      prevent: (node) => node.hasAttribute("data-lenis-prevent"),
    });
    const tick = (seconds: number) => lenis.raf(seconds * 1000);
    const update = () => ScrollTrigger.update();
    lenis.on("scroll", update);
    gsap.ticker.add(tick);
    const track = { value: 0 };
    const animation = gsap.to(track, {
      value: 1,
      ease: "none",
      onUpdate: () => {
        progress.current = track.value;
      },
      scrollTrigger: {
        trigger: host,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.45,
        invalidateOnRefresh: true,
      },
    });
    const resize = new ResizeObserver(() => {
      lenis.resize();
      animation.scrollTrigger?.refresh();
    });
    resize.observe(host);
    return () => {
      resize.disconnect();
      animation.scrollTrigger?.kill();
      animation.kill();
      gsap.ticker.remove(tick);
      lenis.off("scroll", update);
      lenis.destroy();
      progress.current = 0;
    };
  }, [progress, reduced, section]);
  return null;
}
