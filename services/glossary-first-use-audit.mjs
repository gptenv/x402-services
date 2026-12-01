import { z } from 'zod';

const token = z.string().regex(/^[A-Z][A-Z0-9]{1,19}$/);

export default {
  slug: "glossary-first-use-audit",
  name: "Glossary First-use Audit",
  category: "Publishing",
  description: "Check whether glossary acronyms first appear in their configured expansion followed by the acronym in parentheses.",
  schema: z.object({
    glossary: z.array(z.object({ acronym: token, expansion: z.string().trim().min(2).max(120) }).strict()).max(80),
    sections: z.array(z.object({ id: z.string().min(1).max(80), text: z.string().max(6000) }).strict()).max(30),
  }).strict(),
  example: {"glossary":[{"acronym":"API","expansion":"Application Programming Interface"},{"acronym":"GIS","expansion":"Geographic Information System"}],"sections":[{"id":"intro","text":"An API responds."},{"id":"detail","text":"An application programming interface (API) can serve a GIS."}]},
  expected: {"terms":[{"acronym":"API","first_use":"intro","first_definition":"detail","issue":"used_before_definition"},{"acronym":"GIS","first_use":"detail","first_definition":null,"issue":"missing_definition"}]},
  run({ glossary, sections }) {
    if (new Set(glossary.map(term => term.acronym)).size !== glossary.length ||
      new Set(sections.map(section => section.id)).size !== sections.length) {
      throw new Error('Acronyms and section IDs must each be unique.');
    }
    return { terms: glossary.map(({ acronym, expansion }) => {
      const wordCharacters = '[\\p{L}\\p{M}\\p{N}_]';
      const escaped = expansion.split(/\s+/u).map(word => word.replace(/[\\^$.*+?()[\]{}|]/gu, '\\$&')).join('\\s+');
      const definition = new RegExp('(?<!' + wordCharacters + ')' + escaped + '\\s*\\((' + acronym + ')\\)', 'giu');
      const usage = new RegExp('(?<!' + wordCharacters + ')' + acronym + '(?!' + wordCharacters + ')', 'u');
      let first_use = null;
      let first_definition = null;
      let usedBefore = false;
      for (const section of sections) {
        const useAt = section.text.search(usage);
        const match = [...section.text.matchAll(definition)].find(candidate => candidate[1] === acronym);
        if (first_use === null && useAt >= 0) {
          usedBefore = first_definition === null && (!match || useAt < match.index);
          first_use = section.id;
        }
        if (first_definition === null && match) first_definition = section.id;
      }
      const issue = !first_use ? null : !first_definition ? 'missing_definition' : usedBefore ? 'used_before_definition' : null;
      return { acronym, first_use, first_definition, issue };
    }) };
  },
};
