const queueState = require("../models/queueState");

const predictionController = {
  getPrediction() {
    const state = queueState.getState();

    const avg = state.avgConsultationTime || 10;
    const queue = state.patients || [];

    const currentToken = state.currentToken;

    const currentIndex = queue.findIndex(
      (p) => p.token === currentToken
    );

    return queue.map((patient, index) => {
      const position =
        currentIndex === -1 ? index : index - currentIndex - 1;

      const tokensAhead = Math.max(position, 0);

      const waitTime = tokensAhead * avg;

      let message = "Waiting in queue";

      if (tokensAhead === 0) {
        message = "You are next";
      } else if (tokensAhead <= 2) {
        message = "Almost your turn";
      } else {
        message = "Queue is moving normally";
      }

      return {
        token: patient.token,
        name: patient.name,
        position: index + 1,
        tokensAhead,
        estimatedWait: waitTime,
        message,
      };
    });
  },
};

module.exports = predictionController;