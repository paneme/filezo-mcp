import { createFilezoApp } from './app';

interface Env {
  CATALOG_URL?: string;
}

const app = createFilezoApp();

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    return app(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
