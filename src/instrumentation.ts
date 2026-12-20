import type { Instrumentation } from "next";
import { reportError } from "@/lib/report-error";

// Every server error (pages, API routes, form actions) goes to Sentry when SENTRY_DSN is set.
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  await reportError(err, { path: request.path, method: request.method, route: context.routePath, kind: context.routeType });
};
