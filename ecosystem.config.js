/**
 * PM2 reference for production VPS (paths match live deploy).
 */
module.exports = {
  apps: [
    {
      name: 'houseasy-search',
      cwd: '/var/www/houseasy-search',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -H 127.0.0.1 -p 3001',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: '3001',
        HOSTNAME: '127.0.0.1',
      },
    },
    {
      name: 'houseasy-rental',
      cwd: '/var/www/houseasy-app',
      script: 'node_modules/next/dist/bin/next',
      args: 'start -H 127.0.0.1 -p 3002',
      instances: 1,
      exec_mode: 'fork',
      env: {
        NODE_ENV: 'production',
        PORT: '3002',
        HOSTNAME: '127.0.0.1',
      },
    },
  ],
};
