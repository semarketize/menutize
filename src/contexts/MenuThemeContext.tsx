import { createContext, useContext } from "react";

interface MenuTheme {
  primaryColor: string;
  secondaryColor: string;
  saleBadgeUseSecondaryColor?: boolean;
}

const defaultTheme: MenuTheme = {
  primaryColor: "#ea580c",
  secondaryColor: "#fb923c",
  saleBadgeUseSecondaryColor: false,
};

const MenuThemeContext = createContext<MenuTheme>(defaultTheme);

export const MenuThemeProvider = MenuThemeContext.Provider;

export function useMenuTheme() {
  return useContext(MenuThemeContext);
}

/** Convert hex to "r, g, b" string for use in rgba() */
export function hexToRgb(hex: string): string {
  const h = hex.replace("#", "");
  const r = parseInt(h.substring(0, 2), 16);
  const g = parseInt(h.substring(2, 4), 16);
  const b = parseInt(h.substring(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}
