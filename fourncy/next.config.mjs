export default { async rewrites() { return { beforeFiles: [{ source: '/', destination: '/app.html' }] }; } };
