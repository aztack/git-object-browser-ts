
import * as path from 'path';
import { GitServlet } from './git_servlet';

/**
 * The main entry point for starting the Git Object Browser server.
 */
export const execute = (target: string, host: string, port: number) => {
    // The root directory of the project, used to find the `htdocs` folder.
    const root = path.resolve(__dirname, '../../../../htdocs');
    const servlet = new GitServlet(target);

    console.log(`Starting server for git repository at ${target}`);
    console.log(`Serving static files from ${root}`);
    console.log(`Listening on http://${host}:${port}`);

    Bun.serve({
        port,
        hostname: host,

        async fetch(req: Request): Promise<Response> {
            const url = new URL(req.url);

            // API requests are handled by the GitServlet.
            if (url.pathname.startsWith('/json/')) {
                return servlet.handleRequest(req);
            }

            // All other requests are treated as static file requests.
            const filePath = path.join(root, url.pathname === '/' ? 'index.html' : url.pathname);
            const file = Bun.file(filePath);
            
            // Bun.file returns a response automatically handling content type and existence.
            return new Response(file);
        },

        error(error: Error): Response {
            console.error(error);
            return new Response(`<pre>${error}\n${error.stack}</pre>`, {
                status: 500,
                headers: { 'Content-Type': 'text/html' },
            });
        },
    });
};
