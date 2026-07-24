/** Read the raw constructor props off a Declarable instance — for asserting on synthesized shape in unit tests, same helper the k8s lexicon's own composite tests use. */
export function props(member: unknown): Record<string, unknown> {
  return (member as { props: Record<string, unknown> }).props;
}
