import {
  errorExcerpt,
  failed,
  notConfigured,
  type DispatchInput,
  type FetchLike,
  type IntegrationResult,
} from './types.ts';

const ENDPOINT = 'https://api.linear.app/graphql';

/** Creates a Linear issue. `target` is an optional team key (e.g. "ENG"); defaults to the first team. */
export async function createLinearIssue(
  cfg: { apiKey?: string },
  input: DispatchInput,
  fetchImpl: FetchLike
): Promise<IntegrationResult> {
  if (!cfg.apiKey) return notConfigured('linear', 'LINEAR_API_KEY');

  const gql = async (query: string, variables?: Record<string, unknown>) => {
    const res = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: { Authorization: cfg.apiKey!, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    if (!res.ok) throw new Error(`Linear request failed (${res.status}): ${await errorExcerpt(res)}`);
    const json = (await res.json()) as any;
    if (json.errors?.length) {
      throw new Error(`Linear error: ${String(json.errors[0]?.message ?? 'unknown').slice(0, 200)}`);
    }
    return json.data;
  };

  try {
    const teamKey = (input.target ?? '').trim().toUpperCase();
    const teams = (await gql('query { teams(first: 50) { nodes { id key name } } }'))?.teams?.nodes ?? [];
    const team = teamKey ? teams.find((t: any) => String(t.key).toUpperCase() === teamKey) : teams[0];
    if (!team) {
      return failed(
        'linear',
        teamKey ? `Linear team "${teamKey}" was not found.` : 'No Linear teams are visible to this API key.'
      );
    }
    const data = await gql(
      'mutation($input: IssueCreateInput!) { issueCreate(input: $input) { success issue { id identifier url } } }',
      {
        input: {
          teamId: team.id,
          title: input.title.slice(0, 250),
          description: `${input.summary ?? ''}${
            input.codeSnippet ? `\n\n\`\`\`diff\n${input.codeSnippet.slice(0, 3000)}\n\`\`\`` : ''
          }`,
        },
      }
    );
    const issue = data?.issueCreate?.issue;
    if (!data?.issueCreate?.success || !issue?.url) {
      return failed('linear', 'Linear did not confirm issue creation.');
    }
    return {
      status: 'delivered',
      provider: 'linear',
      externalUrl: issue.url,
      detail: `Created ${issue.identifier} in team ${team.key}.`,
    };
  } catch (err) {
    return failed('linear', err instanceof Error ? err.message : 'Linear request failed.');
  }
}
