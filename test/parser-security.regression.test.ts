import { describe, expect, it } from "vitest";
import { parseXml } from "../src/caldav/xml.js";
import { parseICalendar } from "../src/ical/component.js";

describe("hostile parser input regressions", () => {
  it("preserves namespace-aware iCloud DAV multistatus parsing", () => {
    const doc = parseXml('<D:multistatus xmlns:D="DAV:"><D:response><D:href>/cal/</D:href></D:response></D:multistatus>');
    expect(doc.children[0]?.local).toBe("multistatus");
    expect(doc.children[0]?.children[0]?.ns).toBe("DAV:");
  });
  it("rejects mismatched XML closing elements", () => {
    expect(() => parseXml("<a><b></a>")).toThrow();
  });
  it("rejects numeric entities outside Unicode scalar range", () => {
    expect(() => parseXml("<a>&#x110000;</a>")).toThrow();
  });
  it("rejects mismatched or incomplete iCalendar component nesting", () => {
    expect(() => parseICalendar("BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nEND:VCALENDAR\r\n")).toThrow();
  });
  it("does not expand external entities from a DTD", () => {
    const doc = parseXml('<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>');
    expect(doc.children[0]?.text).not.toContain("root:");
  });
});
