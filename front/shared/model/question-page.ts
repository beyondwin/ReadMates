// Questions are persisted as text. Keep the page reference readable by every client.
export function readQuestionPage(value: string) {
  const match = value.match(/^([\s\S]+) \(([1-9]\d{0,4})쪽\)$/);
  return match ? { text: match[1], page: match[2] } : { text: value, page: "" };
}

export function withQuestionPage(text: string, page: string) {
  return text.trim() && page ? text + " (" + page + "쪽)" : text;
}
