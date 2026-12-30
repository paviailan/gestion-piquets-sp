export function normalizeDutySheetValue(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Parse the supported CSV variants exported by common spreadsheet tools. */
export function parseDutySheetCsv(content: string): string[] {
  const lines = content.replace(/^\uFEFF/, "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (!lines.length) return [];
  const first = lines[0];
  const delimiter = [";", ",", "\t"].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const parsed = lines.map(line => {
    const cells: string[] = [];
    let value = "", quoted = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"' && line[i + 1] === '"' && quoted) { value += '"'; i++; }
      else if (char === '"') quoted = !quoted;
      else if (char === delimiter && !quoted) { cells.push(value.trim()); value = ""; }
      else value += char;
    }
    cells.push(value.trim());
    return cells;
  });
  const header = parsed[0].map(normalizeDutySheetValue);
  const nameIndex = header.findIndex(value => ["agent", "nomprenom", "prenomnom", "nomcomplet", "nometprenom", "prenometnom", "identite", "fullname"].includes(value));
  const lastNameIndex = header.findIndex(value => ["nom", "lastname"].includes(value));
  const firstNameIndex = header.findIndex(value => ["prenom", "firstname"].includes(value));
  const matriculeIndex = header.findIndex(value => ["matricule", "numero", "id"].includes(value));
  const hasHeader = nameIndex >= 0 || matriculeIndex >= 0 || lastNameIndex >= 0 || firstNameIndex >= 0;
  const start = hasHeader ? 1 : 0;
  return parsed.slice(start).map(cells => {
    if (hasHeader && matriculeIndex >= 0 && cells[matriculeIndex]) return cells[matriculeIndex];
    if (hasHeader && nameIndex >= 0) return cells[nameIndex] || "";
    if (hasHeader && (lastNameIndex >= 0 || firstNameIndex >= 0)) return [cells[firstNameIndex] || "", cells[lastNameIndex] || ""].filter(Boolean).join(" ");
    return cells.filter(Boolean).join(" ").trim();
  }).filter(Boolean);
}
