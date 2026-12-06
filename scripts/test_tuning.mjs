import { CONFIG } from "../src/core/config.js";
import { createLife, advanceYear, finishTournament, chooseOffer } from "../src/core/engine.js";
import { simulate } from "./simulate.mjs";

const check = (seed, pos, ageLimit, choices) => {
  let s = createLife({ seed, position: pos });
  while (s.age < ageLimit) {
    if (s.phase === "playing") s = advanceYear(s).state;
    else if (s.phase === "tournament") s = finishTournament(s);
    else if (s.phase === "decision") {
      const choice = choices.shift();
      s = chooseOffer(s, choice);
    }
  }
  if (s.phase === "tournament") s = finishTournament(s);
  return { age: s.age, phase: s.phase, offers: s.offers.map(o => o.id), firstPro: s.firstPro };
};

console.log("3 MF:", check(3, "MF", 18, ["local"]));
console.log("415 MF:", check(415, "MF", 22, ["local", "university"]));
console.log("2 DF:", check(2, "DF", 24, ["local", "university", "jfl"]));
console.log("923 DF:", check(923, "DF", 18, ["local"]));
