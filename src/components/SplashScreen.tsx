import React from "react";
import { ScrollingLoader } from "./ScrollingLoader";

interface SplashScreenProps {
  isFading?: boolean;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  isFading = false,
}) => (
  <div
    id="institutional-splash-screen"
    className={`fixed inset-0 z-50 flex h-[100dvh] w-full select-none flex-col items-center justify-center overflow-hidden bg-slate-50 px-6 text-center font-heading transition-opacity duration-[400ms] ease-out ${
      isFading ? "pointer-events-none opacity-0" : "opacity-100"
    }`}
    style={{
      background:
        "radial-gradient(ellipse at 50% 42%, #ffffff 0%, #f8fafc 58%, #eef2f7 100%)",
    }}
    aria-busy="true"
    aria-label="Loading KM100 Inventory Management System"
  >
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 opacity-[0.32]"
      style={{
        backgroundImage:
          "linear-gradient(rgba(71,85,105,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(71,85,105,0.07) 1px, transparent 1px)",
        backgroundSize: "48px 48px",
        maskImage:
          "radial-gradient(ellipse at center, black 0%, transparent 72%)",
      }}
    />
    <div
      aria-hidden="true"
      className="absolute left-0 right-0 top-0 h-[3px] bg-[#f37021] shadow-[0_0_20px_rgba(243,112,33,0.55)]"
    />

    <div className="relative flex flex-col items-center">
      <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.32em] text-primary-700 sm:text-xs">
        KM100
      </p>
      <h1 className="splash-title text-[clamp(1.2rem,3vw,2rem)] font-extrabold tracking-tight text-slate-900 leading-tight">
        Inventory Management System
      </h1>

      <div className="mt-8 flex justify-center px-4 sm:mt-10">
        <ScrollingLoader
          text="Loading"
          size="4em"
          className="scale-[0.68] sm:scale-[1.2]"
          textColor="#334155"
          shadowColor="#94a3b8"
          accentColor="#f37021"
        />
      </div>
    </div>
  </div>
);

export default SplashScreen;
