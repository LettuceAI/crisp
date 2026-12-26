import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { CharacterCard } from "./CharacterCard";

describe("CharacterCard", () => {
  it("writes in white on the dark tint made from a name", () => {
    expect(renderToStaticMarkup(<CharacterCard name="Cassian" />)).toContain("--color-fg:#ffffff");
  });

  it("keeps the theme's text on a gradient that comes without a text colour", () => {
    expect(renderToStaticMarkup(<CharacterCard name="Cassian" gradient="var(--color-surface-1)" />)).not.toContain("--color-fg:");
  });

  it("uses the text colour that goes with the gradient", () => {
    expect(renderToStaticMarkup(<CharacterCard name="Cassian" gradient="gold" fg="#111111" />)).toContain("--color-fg:#111111");
  });
});
