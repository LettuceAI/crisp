import { describe, expect, it } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ListChoiceGroup, ListChoiceRow } from "./List";

describe("ListChoiceGroup", () => {
  it("names the radio group by its heading and marks the picked row", () => {
    const html = renderToStaticMarkup(
      <ListChoiceGroup label="Style">
        <ListChoiceRow selected title="Roleplay" />
        <ListChoiceRow selected={false} title="Conversational" />
      </ListChoiceGroup>,
    );
    const heading = html.match(/<h3 id="([^"]+)"/)?.[1];
    expect(heading).toBeTruthy();
    expect(html).toContain(`role="radiogroup" aria-labelledby="${heading}"`);
    expect([...html.matchAll(/role="radio" data-choice-row="" aria-checked="(true|false)"/g)].map((match) => match[1])).toEqual(["true", "false"]);
  });

  it("offers a checkbox row for lists with any number of picks", () => {
    expect(renderToStaticMarkup(<ListChoiceRow selected indicator="checkbox" title="Mira" />)).toContain('role="checkbox" data-choice-row="" aria-checked="true"');
  });
});
