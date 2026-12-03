import { describe, expect, it } from "vitest";

import { IMPORT_COLUMNS, parseCsv, parsePatientsCsv } from "@/lib/import/patients-csv";

// All people here are fake.
const HEADER = IMPORT_COLUMNS.join(",");
const TODAY = "2026-12-03";

describe("CSV reading", () => {
  it("handles quotes, commas, line breaks and a byte-order mark", () => {
    expect(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\n\n"two\nlines",z\n')).toEqual([
      ["a", "b"],
      ["x, y", 'say "hi"'],
      ["two\nlines", "z"],
    ]);
    expect(parseCsv("")).toEqual([]);
    expect(parseCsv("a,b")).toEqual([["a", "b"]]);
  });
});

describe("patient import file", () => {
  it("reads good rows and tidies them", () => {
    const { rows, problems } = parsePatientsCsv(
      [
        "First Name,middle_name,LAST_NAME,sex,date_of_birth,guardian_name,relationship,mobile,email",
        'Alpha,,Fake,F,2024-01-31,"Parent, One",Mother,0917 000 1001,PARENT@EXAMPLE.TEST',
        "Bravo,Mid,Fake,male,2025-06-06,Parent One,Mother,,",
      ].join("\n"),
      TODAY,
    );
    expect(problems).toEqual([]);
    expect(rows).toEqual([
      {
        firstName: "Alpha",
        middleName: null,
        lastName: "Fake",
        sex: "female",
        dob: "2024-01-31",
        guardianName: "Parent, One",
        relationship: "Mother",
        mobile: "+639170001001",
        email: "parent@example.test",
      },
      {
        firstName: "Bravo",
        middleName: "Mid",
        lastName: "Fake",
        sex: "male",
        dob: "2025-06-06",
        guardianName: "Parent One",
        relationship: "Mother",
        mobile: null,
        email: null,
      },
    ]);
  });

  it("works without the optional columns", () => {
    const { rows, problems } = parsePatientsCsv(
      "first_name,last_name,sex,date_of_birth,guardian_name,relationship\nAlpha,Fake,girl,2024-01-31,Parent,Lola",
      TODAY,
    );
    expect(problems).toEqual([]);
    expect(rows[0]).toMatchObject({ sex: "female", mobile: null, middleName: null });
  });

  it("explains what is wrong with the file as a whole", () => {
    expect(parsePatientsCsv("", TODAY).problems).toEqual([
      { line: 0, message: "import.errors.header" },
    ]);
    expect(parsePatientsCsv("name,birthday\nAlpha,2024", TODAY).problems).toEqual([
      { line: 0, message: "import.errors.header" },
    ]);
    expect(parsePatientsCsv(HEADER, TODAY).problems).toEqual([
      { line: 0, message: "import.errors.empty" },
    ]);
    const many = [
      HEADER,
      ...Array.from({ length: 501 }, (_, i) => `A${i},B,m,2024-01-01,P,M,,`),
    ];
    expect(parsePatientsCsv(many.join("\n"), TODAY).problems).toEqual([
      { line: 0, message: "import.errors.tooManyRows" },
    ]);
  });

  it("points at the line and column of each mistake", () => {
    const { rows, problems } = parsePatientsCsv(
      [
        HEADER,
        "Alpha,,Fake,female,2024-01-31,Parent,Mother,,",
        ",,Fake,x,31/01/2024,,Mother,12345,not-an-email",
        "Charlie,,Fake,male,2027-01-01,Parent,Father,,",
        "alpha,,FAKE,female,2024-01-31,Parent,Mother,,",
        "Delta,,Fake,male,2024-02-30,Parent,Father,,",
      ].join("\n"),
      TODAY,
    );
    expect(rows).toHaveLength(1);
    expect(problems).toEqual([
      { line: 3, column: "first_name", message: "errors.required" },
      { line: 3, column: "guardian_name", message: "errors.required" },
      { line: 3, column: "sex", message: "import.errors.sex" },
      { line: 3, column: "date_of_birth", message: "import.errors.date" },
      { line: 3, column: "mobile", message: "errors.mobile" },
      { line: 3, column: "email", message: "errors.email" },
      { line: 4, column: "date_of_birth", message: "import.errors.dobFuture" },
      { line: 5, message: "import.errors.duplicate" },
      { line: 6, column: "date_of_birth", message: "import.errors.date" },
    ]);
  });

  it("rejects names that are too long", () => {
    const { problems } = parsePatientsCsv(
      `${HEADER}\n${"A".repeat(81)},,Fake,male,2024-01-01,Parent,Father,,`,
      TODAY,
    );
    expect(problems).toEqual([
      { line: 2, column: "first_name", message: "errors.tooLong" },
    ]);
  });
});
