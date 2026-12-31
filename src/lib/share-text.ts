export interface SharePostLabels {
  postWithTask: string;
  postWithoutTask: string;
  tagline: string;
  postHashtag: string;
}

export interface SharePostOptions {
  roleName: string;
  firstTask: string;
  labels: SharePostLabels;
  siteOrigin: string;
  siteUrlAllowed: boolean;
  localePath: string;
}

function fill(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key) => vars[key] ?? whole);
}

/**
 * Build the text that accompanies a membership card. A public site URL is
 * appended once, and only for an https, non-local origin.
 */
export function buildShareText(options: SharePostOptions): string {
  const { roleName, firstTask, labels, siteOrigin, siteUrlAllowed, localePath } = options;
  const template = firstTask ? labels.postWithTask : labels.postWithoutTask;
  const text = fill(template, {
    role: roleName,
    firstTask,
    tagline: labels.tagline,
    hashtag: labels.postHashtag,
  });
  if (!siteUrlAllowed) return text;
  return `${text}\n${siteOrigin.replace(/\/+$/, '')}${localePath}`;
}
