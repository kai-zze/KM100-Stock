/*
 * From Uiverse.io by andrew-manzyk - https://uiverse.io/andrew-manzyk/unlucky-mouse-21
 * MIT License, Copyright (c) andrew-manzyk (Andrew Manzyk)
 */
import React from "react";
import "./ScrollingLoader.css";

export interface ScrollingLoaderProps {
  text?: string;
  className?: string;
  /** Sets the animated loader's main size, matching Uiverse's --main-size. */
  size?: string;
  textColor?: string;
  shadowColor?: string;
  accentColor?: string;
}

export const ScrollingLoader: React.FC<ScrollingLoaderProps> = ({
  text = "Loading",
  className = "",
  size = "4em",
  textColor = "#ffffff",
  shadowColor = "#aaaaaa",
  accentColor = textColor,
}) => (
  <div
    className={`km100-scrolling-loader ${className}`}
    role="status"
    aria-label={`${text}...`}
    style={
      {
        "--main-size": size,
        "--text-color": textColor,
        "--shadow-color": shadowColor,
        "--shine-color": `${textColor}40`,
        "--accent-color": accentColor,
      } as React.CSSProperties
    }
  >
    {Array.from({ length: 9 }, (_, index) => (
      <div
        key={index}
        className="km100-scrolling-loader__slice"
        aria-hidden="true"
      >
        <span>{text}</span>
      </div>
    ))}
    <div className="km100-scrolling-loader__line" aria-hidden="true" />
  </div>
);

export default ScrollingLoader;
