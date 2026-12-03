import { describe, expect, it } from "vitest";
import {
  cleanCompanyName,
  cleanFirstName,
  emailMatchesCompany,
  extractDomain,
  isPersonalEmail,
  isValidEmail,
  normalizeEmail,
} from "../lib/cleaning";

describe("email validation", () => {
  it.each([
    ["john@acme.com", true],
    ["  DUPLICATE@ACME.COM  ", true],
    ["first.last+tag@sub.acme.co.uk", true],
    ["not-an-email", false],
    ["a@b", false],
    ["john@@acme.com", false],
    ["john..doe@acme.com", false],
    ["john@acme", false],
    ["", false],
  ])("%s -> %s", (input, expected) => {
    expect(isValidEmail(normalizeEmail(input))).toBe(expected);
  });
});

describe("personal emails and domain matching (examples from the brief)", () => {
  const keep = (email: string, website: string) => {
    const domain = extractDomain(website);
    return !isPersonalEmail(email, domain) && emailMatchesCompany(email, domain, null);
  };

  it("jane@gmail.com / acme.com -> drop", () => expect(keep("jane@gmail.com", "acme.com")).toBe(false));
  it("jane@gmail.com / gmail.com -> keep", () => expect(keep("jane@gmail.com", "gmail.com")).toBe(true));
  it("lee@otherco.com / acme.com -> drop", () => expect(keep("lee@otherco.com", "acme.com")).toBe(false));
  it("pat@acme.io / acme.com -> keep", () => expect(keep("pat@acme.io", "acme.com")).toBe(true));
  it("john@acme.com / acme.com -> keep", () => expect(keep("john@acme.com", "acme.com")).toBe(true));

  it("handles urls and sub-domains", () => {
    expect(extractDomain("http://www.GhostDraft.com/about")).toBe("ghostdraft.com");
    expect(keep("scott@ghostdraft.com", "http://www.GhostDraft.com")).toBe(true);
    expect(keep("a@mail.acme.co.uk", "https://acme.com")).toBe(true);
    expect(keep("steve@adapttechteam.com", "https://go.adapttechnology.com/x")).toBe(true);
    expect(keep("laura@subscribeit.com", "http://www.AllBlueSolutions.com")).toBe(false);
  });

  it("falls back to the company name when there is no website", () => {
    expect(emailMatchesCompany("a@northwind.com", null, "Northwind LLC")).toBe(true);
    expect(emailMatchesCompany("a@gst.com", null, "Golden Star Technology Inc")).toBe(true);
    expect(emailMatchesCompany("a@random.com", null, "Northwind LLC")).toBe(false);
  });
});

describe("first name cleaning", () => {
  it.each([
    ["Dr. Jane", "Jane"],
    ["Prof. John", "John"],
    ["Dr. Mary Ann", "Mary"],
    ["Jane Smith", "Jane Smith"],
    ["Mary Beth", "Mary Beth"],
    ["Mr John", "John"],
    ["Professor X", "X"],
    ["Sara 🚀", "Sara"],
    ["⭐ Anna Maria", "Anna"],
    ["wagner", "Wagner"],
    ["JD", "JD"],
    ["MOHAN", "Mohan"],
    ["Marie-Pier", "Marie-Pier"],
  ])("%s -> %s", (input, expected) => {
    expect(cleanFirstName(input)).toBe(expected);
  });
});

describe("company name cleaning", () => {
  it.each([
    ["Forceget Supply Chain Logistics - Powered by AI", "Forceget Supply Chain Logistics"],
    ["TFWW, Inc (TForce Worldwide)", "TForce Worldwide"],
    ["Acme Inc", "Acme"],
    ["Northwind LLC", "Northwind"],
    ["Example Ltd.", "Example"],
    ["Automated Logistics Systems, LLC.", "Automated Logistics Systems"],
    ["IMAGETEC L.P.", "IMAGETEC"],
    ["Hubbard Supply Co.", "Hubbard Supply"],
    ["Foo Pte Ltd", "Foo"],
    ["Bar Co., Ltd.", "Bar"],
    ["Baz L.L.C.", "Baz"],
    ["Golden Star Technology Inc (GST)", "Golden Star Technology"],
    ["Pharmacy Healthcare Solutions, LLC (PHSL)", "Pharmacy Healthcare Solutions"],
    ["Quarry (now Marketbridge)", "Marketbridge"],
    ["Pride Solutions - Global Consultancy Company", "Pride Solutions"],
    ["TeraSky", "TeraSky"],
    ["3545 Consulting-Global", "3545 Consulting-Global"],
  ])("%s -> %s", (input, expected) => {
    expect(cleanCompanyName(input)).toBe(expected);
  });
});
