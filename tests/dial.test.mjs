import assert from "node:assert/strict";
import test from "node:test";
import { dialFraction, scales } from "../lib/dial.ts";

for (const unit of ["bits", "bytes"]) {
  test(unit + " dial matches its marks and interpolates between them", () => {
    const marks = scales[unit];
    const factor = unit === "bytes" ? 8 : 1;
    marks.forEach((mark, i) => {
      assert.equal(dialFraction(mark * factor, unit), i / (marks.length - 1));
      if (!i) return;
      const middle = (marks[i - 1] + mark) / 2;
      assert.ok(Math.abs(dialFraction(middle * factor, unit) - (i - 0.5) / (marks.length - 1)) < 1e-10);
    });
    assert.equal(dialFraction(-1, unit), 0);
    assert.equal(dialFraction(15000, unit), 1);
  });
}
