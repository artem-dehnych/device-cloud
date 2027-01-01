/** For the container health check. Does not call the API, which is rate-limited. */
export function GET() {
  return Response.json({ status: 'live' });
}
