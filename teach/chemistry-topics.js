// Use the approved lesson source for both Key Points and the previews.
window.TEACH_TOPICS ||= {};
window.TEACH_TOPICS.chemistry = {
  lessons: Object.fromEntries(window.CHEMISTRY_REVIEW_LESSONS.map(lesson => [
    lesson.id, { title: lesson.new.title.replace(/^\d+\.\s+/, ''), body: lesson.new.body }
  ])),
  of: {},
  repeats: {}
};

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2001-q1": "chemistry-gas-measurements",
  "chemistry-2001-q2": "chemistry-combination-laws",
  "chemistry-2001-q3": "chemistry-energetics",
  "chemistry-2001-q4": "chemistry-energetics",
  "chemistry-2001-q5": "chemistry-calcium",
  "chemistry-2001-q6": "chemistry-atomic-models-quantum",
  "chemistry-2001-q7": "chemistry-atomic-models-quantum",
  "chemistry-2001-q8": "chemistry-nuclear-basics",
  "chemistry-2001-q9": "chemistry-gas-measurements",
  "chemistry-2001-q10": "chemistry-atomic-models-quantum",
  "chemistry-2001-q11": "chemistry-atomic-models-quantum",
  "chemistry-2001-q12": "chemistry-gas-measurements",
  "chemistry-2001-q13": "chemistry-town-water",
  "chemistry-2001-q14": "chemistry-environmental-pollution",
  "chemistry-2001-q15": "chemistry-energetics",
  "chemistry-2001-q16": "chemistry-separation-extension",
  "chemistry-2001-q17": "chemistry-water-solubility",
  "chemistry-2001-q18": "chemistry-water-solubility",
  "chemistry-2001-q19": "chemistry-water-solubility",
  "chemistry-2001-q20": "chemistry-hydrogen-oxygen",
  "chemistry-2001-q21": "chemistry-environmental-pollution",
  "chemistry-2001-q22": "chemistry-redox",
  "chemistry-2001-q23": "chemistry-energetics",
  "chemistry-2001-q24": "chemistry-electrolysis",
  "chemistry-2001-q25": "chemistry-equilibrium",
  "chemistry-2001-q26": "chemistry-electrolysis",
  "chemistry-2001-q27": "chemistry-energetics",
  "chemistry-2001-q28": "chemistry-reaction-rates",
  "chemistry-2001-q29": "chemistry-redox",
  "chemistry-2001-q30": "chemistry-equilibrium",
  "chemistry-2001-q31": "chemistry-alkanoic-acids",
  "chemistry-2001-q32": "chemistry-redox",
  "chemistry-2001-q33": "chemistry-redox",
  "chemistry-2001-q34": "chemistry-energetics",
  "chemistry-2001-q35": "chemistry-alkynes",
  "chemistry-2001-q36": "chemistry-proteins-enzymes",
  "chemistry-2001-q37": "chemistry-alkanols",
  "chemistry-2001-q38": "chemistry-benzene",
  "chemistry-2001-q39": "chemistry-alkenes",
  "chemistry-2001-q40": "chemistry-halogens",
  "chemistry-2001-q41": "chemistry-organic-foundations",
  "chemistry-2001-q42": "chemistry-carbohydrates",
  "chemistry-2001-q43": "chemistry-polymer-materials",
  "chemistry-2001-q44": "chemistry-metals-sodium",
  "chemistry-2001-q45": "chemistry-alkanals-alkanones",
  "chemistry-2001-q46": "chemistry-calcium",
  "chemistry-2001-q47": "chemistry-nitrogen",
  "chemistry-2001-q48": "chemistry-alkanols",
  "chemistry-2001-q49": "chemistry-iron",
  "chemistry-2001-q50": "chemistry-carbon"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2005-q1": "chemistry-acids-bases",
  "chemistry-2005-q2": "chemistry-electrolysis",
  "chemistry-2005-q3": "chemistry-acids-bases",
  "chemistry-2005-q4": "chemistry-energetics",
  "chemistry-2005-q6": "chemistry-energetics",
  "chemistry-2005-q7": "chemistry-electrolysis",
  "chemistry-2005-q8": "chemistry-sulfur",
  "chemistry-2005-q9": "chemistry-nitrogen",
  "chemistry-2005-q10": "chemistry-redox",
  "chemistry-2005-q11": "chemistry-alkenes",
  "chemistry-2005-q12": "chemistry-carbohydrates",
  "chemistry-2005-q14": "chemistry-alkanals-alkanones",
  "chemistry-2005-q15": "chemistry-alkanoates-soaps",
  "chemistry-2005-q16": "chemistry-alkanes",
  "chemistry-2005-q17": "chemistry-alkynes",
  "chemistry-2005-q18": "chemistry-alkenes"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2005-q21": "chemistry-water-solubility",
  "chemistry-2005-q22": "chemistry-environmental-pollution",
  "chemistry-2005-q25": "chemistry-town-water",
  "chemistry-2005-q26": "chemistry-mole",
  "chemistry-2005-q27": "chemistry-bonding",
  "chemistry-2005-q28": "chemistry-matter",
  "chemistry-2005-q29": "chemistry-separation",
  "chemistry-2005-q30": "chemistry-atomic",
  "chemistry-2005-q31": "chemistry-bonding",
  "chemistry-2005-q32": "chemistry-matter",
  "chemistry-2005-q33": "chemistry-gases",
  "chemistry-2005-q35": "chemistry-atomic-models-quantum",
  "chemistry-2005-q36": "chemistry-gas-measurements",
  "chemistry-2005-q37": "chemistry-aluminium",
  "chemistry-2005-q38": "chemistry-nitrogen",
  "chemistry-2005-q39": "chemistry-equilibrium",
  "chemistry-2005-q40": "chemistry-sulfur",
  "chemistry-2005-q41": "chemistry-equilibrium",
  "chemistry-2005-q42": "chemistry-metals-sodium",
  "chemistry-2005-q44": "chemistry-earth-spheres",
  "chemistry-2005-q45": "chemistry-periodic",
  "chemistry-2005-q46": "chemistry-industry",
  "chemistry-2005-q47": "chemistry-separation",
  "chemistry-2005-q49": "chemistry-iron",
  "chemistry-2005-q50": "chemistry-carbon"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2005-q43": "chemistry-reaction-rates"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2002-q1": "chemistry-organic-foundations",
  "chemistry-2002-q2": "chemistry-mole",
  "chemistry-2002-q3": "chemistry-separation-extension",
  "chemistry-2002-q4": "chemistry-mole",
  "chemistry-2002-q6": "chemistry-qualitative-tests",
  "chemistry-2002-q7": "chemistry-qualitative-tests",
  "chemistry-2002-q8": "chemistry-alkenes",
  "chemistry-2002-q9": "chemistry-qualitative-tests",
  "chemistry-2002-q10": "chemistry-alkanols",
  "chemistry-2002-q11": "chemistry-alkanols",
  "chemistry-2002-q12": "chemistry-alkynes",
  "chemistry-2002-q15": "chemistry-alkanoates-soaps",
  "chemistry-2002-q16": "chemistry-industry",
  "chemistry-2002-q20": "chemistry-carbon",
  "chemistry-2002-q22": "chemistry-metals-sodium"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2005-q19":"chemistry-water-solubility"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2005-q20":"chemistry-earth-spheres"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2005-q48":"chemistry-qualitative-tests"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q25": "chemistry-gas-measurements"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q26": "chemistry-bonding"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q27": "chemistry-gases"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q28": "chemistry-carbon"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q29": "chemistry-atomic"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q30": "chemistry-gas-measurements"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q31": "chemistry-redox"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q32": "chemistry-energetics"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q33": "chemistry-redox"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q36": "chemistry-electrolysis"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q37": "chemistry-equilibrium"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q38": "chemistry-reaction-rates"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q39": "chemistry-electrolysis"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q40": "chemistry-energetics"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q41": "chemistry-qualitative-tests"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q44": "chemistry-titration"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q45": "chemistry-water-solubility"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q46": "chemistry-acids-bases"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q49": "chemistry-alkanols"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q50": "chemistry-water-solubility"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2002-q18": "chemistry-alkanes",
  "chemistry-2002-q21": "chemistry-industry",
  "chemistry-2002-q23": "chemistry-atomic",
  "chemistry-2002-q24": "chemistry-nuclear-basics",
  "chemistry-2002-q35": "chemistry-equilibrium",
  "chemistry-2002-q43": "chemistry-water-solubility",
  "chemistry-2002-q47": "chemistry-sulfur",
  "chemistry-2002-q48": "chemistry-environmental-pollution"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2003-q1": "chemistry-mole",
  "chemistry-2003-q2": "chemistry-matter",
  "chemistry-2003-q5": "chemistry-equations",
  "chemistry-2003-q7": "chemistry-periodic",
  "chemistry-2003-q8": "chemistry-gases",
  "chemistry-2003-q10": "chemistry-gases",
  "chemistry-2003-q11": "chemistry-atomic-models-quantum",
  "chemistry-2003-q12": "chemistry-bonding",
  "chemistry-2003-q14": "chemistry-acids-bases",
  "chemistry-2003-q16": "chemistry-alkanoates-soaps",
  "chemistry-2003-q17": "chemistry-mole",
  "chemistry-2003-q18": "chemistry-environmental-pollution",
  "chemistry-2003-q19": "chemistry-mole",
  "chemistry-2003-q20": "chemistry-water-solubility",
  "chemistry-2003-q21": "chemistry-equilibrium",
  "chemistry-2003-q27": "chemistry-electrolysis",
  "chemistry-2003-q28": "chemistry-energetics",
  "chemistry-2003-q30": "chemistry-electrolysis",
  "chemistry-2003-q32": "chemistry-transition-metals",
  "chemistry-2003-q34": "chemistry-sulfur",
  "chemistry-2003-q35": "chemistry-qualitative-tests",
  "chemistry-2003-q36": "chemistry-calcium",
  "chemistry-2003-q37": "chemistry-halogens",
  "chemistry-2003-q38": "chemistry-iron",
  "chemistry-2003-q40": "chemistry-alkenes",
  "chemistry-2003-q41": "chemistry-carbohydrates",
  "chemistry-2003-q42": "chemistry-alkanes"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2004-q2": "chemistry-equilibrium",
  "chemistry-2004-q3": "chemistry-redox",
  "chemistry-2004-q5": "chemistry-electrolysis",
  "chemistry-2004-q6": "chemistry-redox",
  "chemistry-2004-q7": "chemistry-equilibrium",
  "chemistry-2004-q9": "chemistry-redox",
  "chemistry-2004-q10": "chemistry-mole",
  "chemistry-2004-q11": "chemistry-matter",
  "chemistry-2004-q12": "chemistry-matter",
  "chemistry-2004-q13": "chemistry-mole",
  "chemistry-2004-q15": "chemistry-organic-foundations",
  "chemistry-2004-q16": "chemistry-alkanols",
  "chemistry-2004-q17": "chemistry-alkanoates-soaps",
  "chemistry-2004-q18": "chemistry-alkynes",
  "chemistry-2004-q20": "chemistry-alkanes",
  "chemistry-2004-q21": "chemistry-alkanes",
  "chemistry-2004-q22": "chemistry-alkanoates-soaps",
  "chemistry-2004-q23": "chemistry-alkanoic-acids",
  "chemistry-2004-q24": "chemistry-alkanes",
  "chemistry-2004-q27": "chemistry-salts",
  "chemistry-2004-q28": "chemistry-environmental-pollution",
  "chemistry-2004-q29": "chemistry-titration",
  "chemistry-2004-q31": "chemistry-water-solubility",
  "chemistry-2004-q32": "chemistry-matter",
  "chemistry-2004-q33": "chemistry-atomic-models-quantum"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2005-q13": "chemistry-qualitative-tests",
  "chemistry-2005-q23": "chemistry-separation",
  "chemistry-2005-q34": "chemistry-nuclear-basics"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2003-q3": "chemistry-mole",
  "chemistry-2003-q45": "chemistry-benzene",
  "chemistry-2003-q46": "chemistry-alkanols",
  "chemistry-2003-q47": "chemistry-mole",
  "chemistry-2003-q48": "chemistry-petroleum",
  "chemistry-2003-q49": "chemistry-carbohydrates",
  "chemistry-2003-q50": "chemistry-petroleum"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2004-q35": "chemistry-bonding",
  "chemistry-2004-q38": "chemistry-atomic",
  "chemistry-2004-q39": "chemistry-periodic",
  "chemistry-2004-q40": "chemistry-nuclear-basics",
  "chemistry-2004-q41": "chemistry-gases",
  "chemistry-2004-q42": "chemistry-carbon",
  "chemistry-2004-q43": "chemistry-aluminium",
  "chemistry-2004-q44": "chemistry-transition-metals",
  "chemistry-2004-q45": "chemistry-carbon",
  "chemistry-2004-q46": "chemistry-bonding",
  "chemistry-2004-q47": "chemistry-metals-sodium",
  "chemistry-2004-q48": "chemistry-metals-sodium",
  "chemistry-2004-q49": "chemistry-sulfur",
  "chemistry-2004-q50": "chemistry-halogens"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2003-q6":"chemistry-atomic"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2004-q4":"chemistry-energetics"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2004-q34":"chemistry-hydrogen-oxygen"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2003-q23": "chemistry-electrolysis",
  "chemistry-2003-q24": "chemistry-reaction-rates",
  "chemistry-2003-q25": "chemistry-redox",
  "chemistry-2003-q26": "chemistry-equilibrium"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2004-q8": "chemistry-energetics",
  "chemistry-2004-q14": "chemistry-polymer-materials",
  "chemistry-2004-q19": "chemistry-alkynes",
  "chemistry-2004-q25": "chemistry-environmental-pollution",
  "chemistry-2004-q26": "chemistry-water-solubility"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2002-q34":"chemistry-reaction-rates"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2003-q4": "chemistry-separation",
  "chemistry-2003-q29": "chemistry-energetics",
  "chemistry-2003-q31": "chemistry-halogens",
  "chemistry-2003-q33": "chemistry-metals-sodium"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2004-q1": "chemistry-electrolysis",
  "chemistry-2004-q37": "chemistry-gas-measurements"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2004-q36":"chemistry-hydrogen-oxygen"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2002-q5": "chemistry-separation",
  "chemistry-2002-q13": "chemistry-hydrogen-oxygen",
  "chemistry-2002-q14": "chemistry-polymer-materials",
  "chemistry-2002-q17": "chemistry-alkanols",
  "chemistry-2002-q19": "chemistry-polymer-materials",
  "chemistry-2002-q42": "chemistry-acids-bases"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2003-q9": "chemistry-atomic-models-quantum",
  "chemistry-2003-q13": "chemistry-environmental-pollution",
  "chemistry-2003-q15": "chemistry-alkanoates-soaps",
  "chemistry-2003-q22": "chemistry-reaction-rates",
  "chemistry-2003-q26": "chemistry-equilibrium",
  "chemistry-2003-q39": "chemistry-nitrogen",
  "chemistry-2003-q43": "chemistry-alkanoates-soaps",
  "chemistry-2003-q44": "chemistry-alkanoates-soaps"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2004-q30": "chemistry-water-solubility",
  "chemistry-2004-q46": "chemistry-bonding"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2005-q5": "chemistry-redox",
  "chemistry-2005-q24": "chemistry-environmental-pollution"
});

Object.assign(window.TEACH_TOPICS.chemistry.repeats, {
  "chemistry-2001-q29": "chemistry-nitrogen-oxidation-no-reactions",
  "chemistry-2005-q5": "chemistry-nitrogen-oxidation-no-reactions"
});
