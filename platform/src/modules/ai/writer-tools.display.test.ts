import { describe, expect, it } from "vitest";
import { questionsMessage, splitPoint } from "./writer-tools";

describe("splitPoint: a bold headline for each analysis point", () => {
  it("uses a short lead-in before a colon", () => {
    expect(splitPoint("Target mismatch: the role needs 9 years of engineering experience.")).toEqual({
      head: "Target mismatch",
      rest: "the role needs 9 years of engineering experience.",
    });
  });
  it("uses a short first sentence", () => {
    expect(splitPoint("Skills section is weak. 'Java Programmer' is a claim with no proof.")).toEqual({
      head: "Skills section is weak.",
      rest: "'Java Programmer' is a claim with no proof.",
    });
  });
  it("leaves a single long sentence as it is", () => {
    const point =
      "Experience is only three short internships and unpaid volunteering, none of it related to roads or construction";
    expect(splitPoint(point)).toEqual({ head: "", rest: point });
  });
});

describe("questionsMessage", () => {
  it("numbers the questions for WhatsApp, with the client's first name", () => {
    expect(questionsMessage("Glenn Ngio", ["What is your degree?", "Any projects?"])).toBe(
      "Hi Glenn, before we start on your CV, a few quick questions:\n\n1. What is your degree?\n2. Any projects?\n\nThank you!",
    );
  });
});
