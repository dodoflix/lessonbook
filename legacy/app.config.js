const { expo } = require('./app.json');

// EXPO_BASE_URL (e.g. "/lessonbook") is set only for the GitHub Pages build; local dev and other hosts serve from "/".
module.exports = () => ({
  ...expo,
  experiments: { ...expo.experiments, ...(process.env.EXPO_BASE_URL && { baseUrl: process.env.EXPO_BASE_URL }) },
});
