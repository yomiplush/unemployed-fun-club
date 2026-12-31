import type { APIRoute } from 'astro';
import { AA_POSE_IDS } from '../../../data/aa';
import { buildAaSvg } from '../../../lib/aa-art';

export function getStaticPaths() {
  return AA_POSE_IDS.map((pose) => ({ params: { pose } }));
}

export const GET: APIRoute = ({ params }) => {
  const pose = params.pose as (typeof AA_POSE_IDS)[number] | undefined;
  if (!pose || !AA_POSE_IDS.includes(pose)) {
    return new Response('Not found', { status: 404 });
  }
  return new Response(buildAaSvg(pose), {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=86400',
    },
  });
};
