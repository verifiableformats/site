// The prompt a person gives their agent before asking it for work in one of the family's formats: it says where every
// rule is. It names only formats that are published.
export const FAMILY_PROMPT = `Use the Verifiable Formats (https://verifiableformats.org) for the work I ask you for. For now that is VPF, the Verifiable Plan Format, for every plan.

Before you write a plan, get the rules, in the first of these ways you can:
1. Connect the MCP server https://verifiableformats.org/mcp. Read vpf_guide first, start from vpf_examples, check every plan with vpf_check and tell it to me with vpf_show.
2. Install the vpf-plans skill from https://github.com/verifiableformats/vpf/tree/main/skills/vpf-plans where you read your skills, and follow it.
3. Read https://verifiableformats.org/llms-full.txt.

Then, for every plan:
- Follow those rules. Do not guess a field.
- Check the plan with vpf_check, or with \`npx -y @verifiableplanformat/vpf check plan.vpf.json\`, and fix every problem until there is none.
- Give me the file and the plan in plain words: what each step does, who does it and what proves it is done.

Tell me now which of the three ways you used.`;
