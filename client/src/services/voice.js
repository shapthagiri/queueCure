const voice = {
  speak(text) {
    if (!("speechSynthesis" in window)) {
      console.warn("Speech synthesis not supported");
      return;
    }

    // Stop previous speech (important for hackathon smoothness)
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);

    utterance.rate = 1;
    utterance.pitch = 1;
    utterance.volume = 1;

    // Optional: pick a clearer voice if available
    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.includes("en")) || voices[0];

    if (preferred) utterance.voice = preferred;

    window.speechSynthesis.speak(utterance);
  },
};

export default voice;