const app = require('./app');

if (require.main === module) {
    app.startServer(52273);
}

module.exports = app;
