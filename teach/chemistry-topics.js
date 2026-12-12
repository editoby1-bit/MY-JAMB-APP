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

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2006-q1": "chemistry-energetics",
  "chemistry-2006-q2": "chemistry-titration",
  "chemistry-2006-q3": "chemistry-redox",
  "chemistry-2006-q4": "chemistry-electrolysis",
  "chemistry-2006-q5": "chemistry-nitrogen",
  "chemistry-2006-q6": "chemistry-energetics",
  "chemistry-2006-q7": "chemistry-electrolysis",
  "chemistry-2006-q8": "chemistry-redox",
  "chemistry-2006-q9": "chemistry-redox",
  "chemistry-2006-q10": "chemistry-electrolysis",
  "chemistry-2006-q11": "chemistry-mole",
  "chemistry-2006-q12": "chemistry-separation",
  "chemistry-2006-q13": "chemistry-mole",
  "chemistry-2006-q15": "chemistry-mole",
  "chemistry-2006-q16": "chemistry-atomic",
  "chemistry-2006-q17": "chemistry-atomic-models-quantum",
  "chemistry-2006-q18": "chemistry-matter",
  "chemistry-2006-q19": "chemistry-periodic",
  "chemistry-2006-q20": "chemistry-atomic-models-quantum",
  "chemistry-2006-q21": "chemistry-gases",
  "chemistry-2006-q22": "chemistry-alkanoic-acids",
  "chemistry-2006-q23": "chemistry-alkanols",
  "chemistry-2006-q24": "chemistry-alkanes",
  "chemistry-2006-q25": "chemistry-alkenes",
  "chemistry-2006-q27": "chemistry-gas-measurements",
  "chemistry-2006-q28": "chemistry-alkynes",
  "chemistry-2006-q30": "chemistry-carbon",
  "chemistry-2006-q31": "chemistry-water-solubility",
  "chemistry-2006-q32": "chemistry-carbon",
  "chemistry-2006-q33": "chemistry-water-solubility",
  "chemistry-2006-q34": "chemistry-environmental-pollution",
  "chemistry-2006-q35": "chemistry-water-solubility",
  "chemistry-2006-q36": "chemistry-alkanoates-soaps",
  "chemistry-2006-q37": "chemistry-nitrogen",
  "chemistry-2006-q38": "chemistry-equilibrium",
  "chemistry-2006-q39": "chemistry-iron",
  "chemistry-2006-q40": "chemistry-carbon",
  "chemistry-2006-q41": "chemistry-qualitative-tests",
  "chemistry-2006-q42": "chemistry-reaction-rates",
  "chemistry-2006-q43": "chemistry-hydrogen-oxygen"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2006-q14": "chemistry-nuclear-basics",
  "chemistry-2006-q29": "chemistry-petroleum",
  "chemistry-2006-q44": "chemistry-nitrogen",
  "chemistry-2006-q45": "chemistry-halogens",
  "chemistry-2006-q46": "chemistry-reaction-rates",
  "chemistry-2006-q47": "chemistry-periodic",
  "chemistry-2006-q48": "chemistry-qualitative-tests",
  "chemistry-2006-q49": "chemistry-qualitative-tests",
  "chemistry-2006-q50": "chemistry-redox"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2006-q26":"chemistry-alkenes"});

Object.assign(window.TEACH_TOPICS.chemistry.repeats, {
  "chemistry-2001-q40": "chemistry-chlorine-water-sunlight",
  "chemistry-2006-q45": "chemistry-chlorine-water-sunlight",
  "chemistry-2001-q9": "chemistry-gas-kinetic-temperature",
  "chemistry-2003-q8": "chemistry-gas-kinetic-temperature"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2007-q1": "chemistry-separation",
  "chemistry-2007-q2": "chemistry-equations",
  "chemistry-2007-q3": "chemistry-mole",
  "chemistry-2007-q4": "chemistry-gases",
  "chemistry-2007-q5": "chemistry-mole",
  "chemistry-2007-q6": "chemistry-bonding",
  "chemistry-2007-q7": "chemistry-atomic",
  "chemistry-2007-q8": "chemistry-atomic-models-quantum",
  "chemistry-2007-q10": "chemistry-periodic",
  "chemistry-2007-q11": "chemistry-nitrogen",
  "chemistry-2007-q12": "chemistry-water-solubility",
  "chemistry-2007-q13": "chemistry-water-solubility",
  "chemistry-2007-q14": "chemistry-mole",
  "chemistry-2007-q16": "chemistry-environmental-pollution",
  "chemistry-2007-q17": "chemistry-industry",
  "chemistry-2007-q18": "chemistry-mole",
  "chemistry-2007-q19": "chemistry-salts",
  "chemistry-2007-q20": "chemistry-electrolysis",
  "chemistry-2007-q21": "chemistry-redox",
  "chemistry-2007-q22": "chemistry-electrolysis",
  "chemistry-2007-q23": "chemistry-redox",
  "chemistry-2007-q25": "chemistry-energetics"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2007-q28": "chemistry-equilibrium",
  "chemistry-2007-q29": "chemistry-equilibrium",
  "chemistry-2007-q30": "chemistry-qualitative-tests",
  "chemistry-2007-q31": "chemistry-sulfur",
  "chemistry-2007-q34": "chemistry-halogens",
  "chemistry-2007-q35": "chemistry-halogens",
  "chemistry-2007-q36": "chemistry-iron",
  "chemistry-2007-q37": "chemistry-calcium",
  "chemistry-2007-q38": "chemistry-metals-sodium",
  "chemistry-2007-q39": "chemistry-metals-sodium",
  "chemistry-2007-q40": "chemistry-copper-alloys",
  "chemistry-2007-q41": "chemistry-petroleum",
  "chemistry-2007-q42": "chemistry-alkanoates-soaps",
  "chemistry-2007-q44": "chemistry-organic-foundations",
  "chemistry-2007-q45": "chemistry-alkanes",
  "chemistry-2007-q46": "chemistry-alkanoates-soaps",
  "chemistry-2007-q49": "chemistry-benzene",
  "chemistry-2007-q50": "chemistry-alkanes"
});

Object.assign(window.TEACH_TOPICS.chemistry.repeats, {
  "chemistry-2007-q35": "chemistry-chlorine-water-sunlight",
  "chemistry-2002-q50": "chemistry-kettle-temporary-hardness",
  "chemistry-2007-q12": "chemistry-kettle-temporary-hardness"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2007-q9": "chemistry-atomic-models-quantum",
  "chemistry-2007-q15": "chemistry-water-solubility",
  "chemistry-2007-q24": "chemistry-energetics",
  "chemistry-2007-q26": "chemistry-reaction-rates",
  "chemistry-2007-q27": "chemistry-reaction-rates",
  "chemistry-2007-q32": "chemistry-carbon",
  "chemistry-2007-q33": "chemistry-carbon",
  "chemistry-2007-q43": "chemistry-alkanols",
  "chemistry-2007-q47": "chemistry-petroleum",
  "chemistry-2007-q48": "chemistry-benzene"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2008-q1": "chemistry-separation",
  "chemistry-2008-q2": "chemistry-water-solubility",
  "chemistry-2008-q3": "chemistry-mole",
  "chemistry-2008-q4": "chemistry-mole",
  "chemistry-2008-q5": "chemistry-gases",
  "chemistry-2008-q6": "chemistry-matter",
  "chemistry-2008-q7": "chemistry-atomic-models-quantum",
  "chemistry-2008-q8": "chemistry-atomic",
  "chemistry-2008-q9": "chemistry-atomic-models-quantum",
  "chemistry-2008-q10": "chemistry-periodic",
  "chemistry-2008-q11": "chemistry-nuclear-basics",
  "chemistry-2008-q12": "chemistry-town-water",
  "chemistry-2008-q13": "chemistry-town-water",
  "chemistry-2008-q14": "chemistry-qualitative-tests",
  "chemistry-2008-q15": "chemistry-polymer-materials",
  "chemistry-2008-q16": "chemistry-mole",
  "chemistry-2008-q17": "chemistry-environmental-pollution",
  "chemistry-2008-q18": "chemistry-acids-bases",
  "chemistry-2008-q19": "chemistry-alkanoic-acids",
  "chemistry-2008-q20": "chemistry-titration",
  "chemistry-2008-q21": "chemistry-salts",
  "chemistry-2008-q22": "chemistry-redox",
  "chemistry-2008-q23": "chemistry-halogens",
  "chemistry-2008-q24": "chemistry-electrolysis",
  "chemistry-2008-q25": "chemistry-electrolysis",
  "chemistry-2008-q26": "chemistry-energetics",
  "chemistry-2008-q27": "chemistry-energetics",
  "chemistry-2008-q28": "chemistry-reaction-rates",
  "chemistry-2008-q29": "chemistry-reaction-rates",
  "chemistry-2008-q30": "chemistry-equilibrium",
  "chemistry-2008-q31": "chemistry-iron",
  "chemistry-2008-q32": "chemistry-nitrogen",
  "chemistry-2008-q33": "chemistry-halogens",
  "chemistry-2008-q34": "chemistry-acids-bases",
  "chemistry-2008-q36": "chemistry-periodic",
  "chemistry-2008-q37": "chemistry-qualitative-tests",
  "chemistry-2008-q38": "chemistry-iron",
  "chemistry-2008-q39": "chemistry-organic-foundations",
  "chemistry-2008-q40": "chemistry-alkanals-alkanones",
  "chemistry-2008-q42": "chemistry-carbohydrates",
  "chemistry-2008-q43": "chemistry-mole"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2008-q35": "chemistry-qualitative-tests",
  "chemistry-2008-q41": "chemistry-alkenes",
  "chemistry-2008-q44": "chemistry-alkynes",
  "chemistry-2008-q45": "chemistry-alkanamines",
  "chemistry-2008-q47": "chemistry-alkanals-alkanones",
  "chemistry-2008-q48": "chemistry-benzene",
  "chemistry-2008-q49": "chemistry-polymer-materials",
  "chemistry-2008-q50": "chemistry-alkanoates-soaps"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2008-q46":"chemistry-alkanols"});

Object.assign(window.TEACH_TOPICS.chemistry.repeats, {
  "chemistry-2002-q17": "chemistry-dehydrate-2-methylbutan-2-ol",
  "chemistry-2008-q46": "chemistry-dehydrate-2-methylbutan-2-ol",
  "chemistry-2002-q12": "chemistry-terminal-alkyne-copper-test",
  "chemistry-2008-q44": "chemistry-terminal-alkyne-copper-test"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2009-q1": "chemistry-separation",
  "chemistry-2009-q2": "chemistry-matter",
  "chemistry-2009-q3": "chemistry-mole",
  "chemistry-2009-q4": "chemistry-mole",
  "chemistry-2009-q5": "chemistry-gases",
  "chemistry-2009-q6": "chemistry-gases",
  "chemistry-2009-q7": "chemistry-atomic",
  "chemistry-2009-q8": "chemistry-atomic",
  "chemistry-2009-q9": "chemistry-atomic-models-quantum",
  "chemistry-2009-q10": "chemistry-atomic-models-quantum",
  "chemistry-2009-q11": "chemistry-transition-metals",
  "chemistry-2009-q12": "chemistry-periodic",
  "chemistry-2009-q13": "chemistry-water-solubility",
  "chemistry-2009-q14": "chemistry-hydrogen-oxygen",
  "chemistry-2009-q15": "chemistry-mole",
  "chemistry-2009-q16": "chemistry-water-solubility",
  "chemistry-2009-q17": "chemistry-environmental-pollution",
  "chemistry-2009-q18": "chemistry-electrolysis",
  "chemistry-2009-q19": "chemistry-mole",
  "chemistry-2009-q20": "chemistry-salts",
  "chemistry-2009-q21": "chemistry-qualitative-tests",
  "chemistry-2009-q22": "chemistry-redox",
  "chemistry-2009-q23": "chemistry-electrolysis",
  "chemistry-2009-q24": "chemistry-electrolysis",
  "chemistry-2009-q25": "chemistry-energetics",
  "chemistry-2009-q26": "chemistry-energetics",
  "chemistry-2009-q27": "chemistry-reaction-rates",
  "chemistry-2009-q28": "chemistry-reaction-rates",
  "chemistry-2009-q29": "chemistry-equilibrium"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2009-q30": "chemistry-equilibrium",
  "chemistry-2009-q31": "chemistry-nitrogen",
  "chemistry-2009-q32": "chemistry-sulfur",
  "chemistry-2009-q33": "chemistry-carbon",
  "chemistry-2009-q34": "chemistry-environmental-pollution",
  "chemistry-2009-q35": "chemistry-carbon",
  "chemistry-2009-q36": "chemistry-periodic",
  "chemistry-2009-q37": "chemistry-nitrogen",
  "chemistry-2009-q38": "chemistry-iron",
  "chemistry-2009-q39": "chemistry-aluminium",
  "chemistry-2009-q40": "chemistry-nitrogen",
  "chemistry-2009-q41": "chemistry-petroleum",
  "chemistry-2009-q43": "chemistry-proteins-enzymes",
  "chemistry-2009-q44": "chemistry-alkanols",
  "chemistry-2009-q45": "chemistry-alkanols",
  "chemistry-2009-q46": "chemistry-qualitative-tests",
  "chemistry-2009-q47": "chemistry-petroleum",
  "chemistry-2009-q48": "chemistry-halogens",
  "chemistry-2009-q49": "chemistry-alkanes",
  "chemistry-2009-q50": "chemistry-alkenes"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2010-q2": "chemistry-matter",
  "chemistry-2010-q3": "chemistry-mole",
  "chemistry-2010-q4": "chemistry-matter",
  "chemistry-2010-q5": "chemistry-gases",
  "chemistry-2010-q6": "chemistry-periodic",
  "chemistry-2010-q7": "chemistry-atomic-models-quantum",
  "chemistry-2010-q8": "chemistry-periodic",
  "chemistry-2010-q9": "chemistry-atomic",
  "chemistry-2010-q10": "chemistry-periodic",
  "chemistry-2010-q11": "chemistry-nuclear-basics",
  "chemistry-2010-q12": "chemistry-periodic",
  "chemistry-2010-q13": "chemistry-water-solubility",
  "chemistry-2010-q14": "chemistry-water-solubility",
  "chemistry-2010-q15": "chemistry-water-solubility",
  "chemistry-2010-q16": "chemistry-industry",
  "chemistry-2010-q17": "chemistry-environmental-pollution",
  "chemistry-2010-q18": "chemistry-iron",
  "chemistry-2010-q19": "chemistry-titration",
  "chemistry-2010-q20": "chemistry-acids-bases",
  "chemistry-2010-q21": "chemistry-water-solubility",
  "chemistry-2010-q22": "chemistry-redox",
  "chemistry-2010-q23": "chemistry-salts",
  "chemistry-2010-q24": "chemistry-iron",
  "chemistry-2010-q25": "chemistry-electrolysis",
  "chemistry-2010-q26": "chemistry-energetics",
  "chemistry-2010-q27": "chemistry-energetics",
  "chemistry-2010-q28": "chemistry-reaction-rates",
  "chemistry-2010-q30": "chemistry-equilibrium",
  "chemistry-2010-q31": "chemistry-qualitative-tests",
  "chemistry-2010-q33": "chemistry-nitrogen",
  "chemistry-2010-q35": "chemistry-copper-alloys",
  "chemistry-2010-q36": "chemistry-iron",
  "chemistry-2010-q37": "chemistry-qualitative-tests",
  "chemistry-2010-q38": "chemistry-iron",
  "chemistry-2010-q39": "chemistry-petroleum",
  "chemistry-2010-q40": "chemistry-alkanes",
  "chemistry-2010-q41": "chemistry-alkynes",
  "chemistry-2010-q42": "chemistry-alkanoic-acids",
  "chemistry-2010-q43": "chemistry-benzene",
  "chemistry-2010-q44": "chemistry-alkenes",
  "chemistry-2010-q45": "chemistry-alkanes",
  "chemistry-2010-q47": "chemistry-alkanes",
  "chemistry-2010-q48": "chemistry-halogens",
  "chemistry-2010-q49": "chemistry-qualitative-tests",
  "chemistry-2010-q50": "chemistry-halogens"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2010-q29": "chemistry-reaction-rates",
  "chemistry-2010-q32": "chemistry-nitrogen",
  "chemistry-2010-q34": "chemistry-sulfur",
  "chemistry-2010-q46": "chemistry-alkanols"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2009-q42":"chemistry-organic-foundations"});

Object.assign(window.TEACH_TOPICS.chemistry.repeats, {
  "chemistry-2003-q10": "chemistry-gas-wall-collisions",
  "chemistry-2009-q5": "chemistry-gas-wall-collisions",
  "chemistry-2003-q2": "chemistry-freezing-physical-change",
  "chemistry-2009-q2": "chemistry-freezing-physical-change",
  "chemistry-2001-q23": "chemistry-ammonia-hcl-entropy",
  "chemistry-2008-q26": "chemistry-ammonia-hcl-entropy",
  "chemistry-2002-q7": "chemistry-aluminium-hydroxide-precipitate",
  "chemistry-2008-q37": "chemistry-aluminium-hydroxide-precipitate",
  "chemistry-2002-q34": "chemistry-kclo3-oxygen-graph",
  "chemistry-2009-q27": "chemistry-kclo3-oxygen-graph",
  "chemistry-2005-q18": "chemistry-ethene-fruit-ripening",
  "chemistry-2010-q44": "chemistry-ethene-fruit-ripening",
  "chemistry-2001-q38": "chemistry-benzene-hydrogenation",
  "chemistry-2008-q48": "chemistry-benzene-hydrogenation",
  "chemistry-2010-q43": "chemistry-benzene-hydrogenation"
});

// 2011 candidate Q1–20.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2011-q2": "chemistry-mole",
  "chemistry-2011-q3": "chemistry-matter",
  "chemistry-2011-q4": "chemistry-separation",
  "chemistry-2011-q5": "chemistry-gas-measurements",
  "chemistry-2011-q6": "chemistry-periodic",
  "chemistry-2011-q7": "chemistry-atomic-models-quantum",
  "chemistry-2011-q8": "chemistry-atomic-models-quantum",
  "chemistry-2011-q9": "chemistry-bonding",
  "chemistry-2011-q10": "chemistry-atomic",
  "chemistry-2011-q11": "chemistry-water-solubility",
  "chemistry-2011-q12": "chemistry-town-water",
  "chemistry-2011-q13": "chemistry-bonding",
  "chemistry-2011-q14": "chemistry-water-solubility",
  "chemistry-2011-q15": "chemistry-water-solubility",
  "chemistry-2011-q16": "chemistry-earth-spheres",
  "chemistry-2011-q17": "chemistry-equilibrium",
  "chemistry-2011-q18": "chemistry-acids-bases",
  "chemistry-2011-q19": "chemistry-salts",
  "chemistry-2011-q20": "chemistry-acids-bases"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2011-q21": "chemistry-environmental-pollution",
  "chemistry-2011-q22": "chemistry-water-solubility",
  "chemistry-2011-q23": "chemistry-energetics",
  "chemistry-2011-q24": "chemistry-electrolysis",
  "chemistry-2011-q25": "chemistry-alkanes",
  "chemistry-2011-q26": "chemistry-iron",
  "chemistry-2011-q27": "chemistry-energetics",
  "chemistry-2011-q28": "chemistry-reaction-rates",
  "chemistry-2011-q29": "chemistry-redox",
  "chemistry-2011-q30": "chemistry-electrolysis",
  "chemistry-2011-q31": "chemistry-halogens",
  "chemistry-2011-q32": "chemistry-iron"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2011-q33": "chemistry-qualitative-tests",
  "chemistry-2011-q34": "chemistry-halogens",
  "chemistry-2011-q35": "chemistry-hydrogen-oxygen",
  "chemistry-2011-q36": "chemistry-nitrogen",
  "chemistry-2011-q37": "chemistry-copper-alloys",
  "chemistry-2011-q38": "chemistry-carbon",
  "chemistry-2011-q39": "chemistry-petroleum",
  "chemistry-2011-q40": "chemistry-organic-foundations",
  "chemistry-2011-q41": "chemistry-polymer-materials",
  "chemistry-2011-q42": "chemistry-organic-foundations",
  "chemistry-2011-q43": "chemistry-mole",
  "chemistry-2011-q44": "chemistry-alkanols",
  "chemistry-2011-q45": "chemistry-alkanes",
  "chemistry-2011-q46": "chemistry-organic-foundations",
  "chemistry-2011-q47": "chemistry-alkanamines",
  "chemistry-2011-q48": "chemistry-alkanals-alkanones",
  "chemistry-2011-q49": "chemistry-alkanes",
  "chemistry-2011-q50": "chemistry-alkanoates-soaps"
});

// 2012 candidate Q2–15.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2012-q2": "chemistry-separation",
  "chemistry-2012-q3": "chemistry-mole",
  "chemistry-2012-q4": "chemistry-gases",
  "chemistry-2012-q5": "chemistry-gases",
  "chemistry-2012-q6": "chemistry-gases",
  "chemistry-2012-q7": "chemistry-matter",
  "chemistry-2012-q8": "chemistry-bonding",
  "chemistry-2012-q9": "chemistry-atomic",
  "chemistry-2012-q10": "chemistry-atomic",
  "chemistry-2012-q11": "chemistry-halogens",
  "chemistry-2012-q12": "chemistry-atomic",
  "chemistry-2012-q13": "chemistry-matter",
  "chemistry-2012-q14": "chemistry-water-solubility",
  "chemistry-2012-q15": "chemistry-town-water"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2012-q16": "chemistry-water-solubility",
  "chemistry-2012-q17": "chemistry-water-solubility",
  "chemistry-2012-q18": "chemistry-environmental-pollution",
  "chemistry-2012-q19": "chemistry-titration",
  "chemistry-2012-q20": "chemistry-acids-bases",
  "chemistry-2012-q21": "chemistry-gases",
  "chemistry-2012-q22": "chemistry-salts",
  "chemistry-2012-q23": "chemistry-redox",
  "chemistry-2012-q24": "chemistry-redox",
  "chemistry-2012-q25": "chemistry-electrolysis",
  "chemistry-2012-q26": "chemistry-metals-sodium",
  "chemistry-2012-q27": "chemistry-energetics",
  "chemistry-2012-q28": "chemistry-energetics",
  "chemistry-2012-q29": "chemistry-reaction-rates"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2012-q30": "chemistry-halogens",
  "chemistry-2012-q31": "chemistry-equilibrium",
  "chemistry-2012-q32": "chemistry-qualitative-tests",
  "chemistry-2012-q33": "chemistry-nitrogen",
  "chemistry-2012-q34": "chemistry-halogens",
  "chemistry-2012-q35": "chemistry-hydrogen-oxygen",
  "chemistry-2012-q36": "chemistry-calcium",
  "chemistry-2012-q37": "chemistry-iron",
  "chemistry-2012-q38": "chemistry-transition-metals",
  "chemistry-2012-q39": "chemistry-metals-sodium",
  "chemistry-2012-q40": "chemistry-alkenes",
  "chemistry-2012-q41": "chemistry-alkanals-alkanones",
  "chemistry-2012-q42": "chemistry-alkanols",
  "chemistry-2012-q43": "chemistry-carbohydrates",
  "chemistry-2012-q44": "chemistry-mole",
  "chemistry-2012-q45": "chemistry-alkynes",
  "chemistry-2012-q46": "chemistry-alkanoates-soaps",
  "chemistry-2012-q47": "chemistry-alkanols",
  "chemistry-2012-q48": "chemistry-alkanals-alkanones",
  "chemistry-2012-q49": "chemistry-alkanols",
  "chemistry-2012-q50": "chemistry-proteins-enzymes"
});

// 2013 candidate Q2–21.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2013-q2": "chemistry-separation",
  "chemistry-2013-q3": "chemistry-gases",
  "chemistry-2013-q4": "chemistry-gas-measurements",
  "chemistry-2013-q5": "chemistry-gases",
  "chemistry-2013-q6": "chemistry-nuclear-basics",
  "chemistry-2013-q7": "chemistry-atomic-models-quantum",
  "chemistry-2013-q8": "chemistry-nuclear-basics",
  "chemistry-2013-q9": "chemistry-bonding",
  "chemistry-2013-q10": "chemistry-bonding",
  "chemistry-2013-q11": "chemistry-bonding",
  "chemistry-2013-q12": "chemistry-earth-spheres",
  "chemistry-2013-q13": "chemistry-qualitative-tests",
  "chemistry-2013-q14": "chemistry-water-solubility",
  "chemistry-2013-q15": "chemistry-water-solubility",
  "chemistry-2013-q16": "chemistry-separation",
  "chemistry-2013-q17": "chemistry-environmental-pollution",
  "chemistry-2013-q18": "chemistry-mole",
  "chemistry-2013-q19": "chemistry-acids-bases",
  "chemistry-2013-q20": "chemistry-salts",
  "chemistry-2013-q21": "chemistry-salts"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2013-q22": "chemistry-redox",
  "chemistry-2013-q23": "chemistry-redox",
  "chemistry-2013-q24": "chemistry-electrolysis",
  "chemistry-2013-q25": "chemistry-electrolysis",
  "chemistry-2013-q26": "chemistry-energetics",
  "chemistry-2013-q27": "chemistry-equilibrium",
  "chemistry-2013-q28": "chemistry-reaction-rates",
  "chemistry-2013-q29": "chemistry-reaction-rates",
  "chemistry-2013-q30": "chemistry-equilibrium",
  "chemistry-2013-q31": "chemistry-carbon",
  "chemistry-2013-q32": "chemistry-nitrogen",
  "chemistry-2013-q33": "chemistry-nitrogen",
  "chemistry-2013-q34": "chemistry-sulfur",
  "chemistry-2013-q35": "chemistry-salts",
  "chemistry-2013-q36": "chemistry-metals-sodium",
  "chemistry-2013-q37": "chemistry-transition-metals"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2013-q38": "chemistry-aluminium",
  "chemistry-2013-q39": "chemistry-alkanols",
  "chemistry-2013-q40": "chemistry-alkanoates-soaps",
  "chemistry-2013-q41": "chemistry-alkanoic-acids",
  "chemistry-2013-q42": "chemistry-alkanals-alkanones",
  "chemistry-2013-q43": "chemistry-alkanoic-acids",
  "chemistry-2013-q44": "chemistry-alkanamines",
  "chemistry-2013-q45": "chemistry-alkanamines",
  "chemistry-2013-q46": "chemistry-petroleum",
  "chemistry-2013-q47": "chemistry-alkanoates-soaps",
  "chemistry-2013-q48": "chemistry-alkanamines",
  "chemistry-2013-q49": "chemistry-alkenes",
  "chemistry-2013-q50": "chemistry-mole"
});

// 2014 candidate Q2–23.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2014-q2": "chemistry-matter",
  "chemistry-2014-q3": "chemistry-mole",
  "chemistry-2014-q4": "chemistry-gases",
  "chemistry-2014-q5": "chemistry-gases",
  "chemistry-2014-q6": "chemistry-periodic",
  "chemistry-2014-q7": "chemistry-periodic",
  "chemistry-2014-q8": "chemistry-bonding",
  "chemistry-2014-q9": "chemistry-atomic",
  "chemistry-2014-q10": "chemistry-atomic",
  "chemistry-2014-q11": "chemistry-atomic",
  "chemistry-2014-q12": "chemistry-earth-spheres",
  "chemistry-2014-q13": "chemistry-water-solubility",
  "chemistry-2014-q14": "chemistry-water-solubility",
  "chemistry-2014-q15": "chemistry-water-solubility",
  "chemistry-2014-q16": "chemistry-matter",
  "chemistry-2014-q17": "chemistry-environmental-pollution",
  "chemistry-2014-q18": "chemistry-alkanoic-acids",
  "chemistry-2014-q19": "chemistry-acids-bases",
  "chemistry-2014-q20": "chemistry-acids-bases",
  "chemistry-2014-q21": "chemistry-salts",
  "chemistry-2014-q22": "chemistry-redox",
  "chemistry-2014-q23": "chemistry-redox"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2014-q24": "chemistry-electrolysis",
  "chemistry-2014-q25": "chemistry-electrolysis",
  "chemistry-2014-q26": "chemistry-energetics",
  "chemistry-2014-q27": "chemistry-energetics",
  "chemistry-2014-q28": "chemistry-equilibrium",
  "chemistry-2014-q29": "chemistry-reaction-rates",
  "chemistry-2014-q30": "chemistry-equilibrium",
  "chemistry-2014-q31": "chemistry-metals-sodium",
  "chemistry-2014-q32": "chemistry-halogens",
  "chemistry-2014-q33": "chemistry-halogens",
  "chemistry-2014-q34": "chemistry-halogens",
  "chemistry-2014-q35": "chemistry-electrolysis",
  "chemistry-2014-q36": "chemistry-calcium",
  "chemistry-2014-q37": "chemistry-calcium",
  "chemistry-2014-q38": "chemistry-qualitative-tests",
  "chemistry-2014-q39": "chemistry-organic-foundations",
  "chemistry-2014-q40": "chemistry-organic-foundations",
  "chemistry-2014-q41": "chemistry-alkanoates-soaps",
  "chemistry-2014-q42": "chemistry-alkynes",
  "chemistry-2014-q43": "chemistry-alkynes",
  "chemistry-2014-q44": "chemistry-alkanols",
  "chemistry-2014-q45": "chemistry-polymer-materials",
  "chemistry-2014-q46": "chemistry-alkanoates-soaps",
  "chemistry-2014-q47": "chemistry-mole",
  "chemistry-2014-q48": "chemistry-polymer-materials",
  "chemistry-2014-q49": "chemistry-petroleum",
  "chemistry-2014-q50": "chemistry-petroleum"
});

// 2015 candidate Q1–20.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2015-q1": "chemistry-bonding",
  "chemistry-2015-q2": "chemistry-environmental-pollution",
  "chemistry-2015-q3": "chemistry-energetics",
  "chemistry-2015-q4": "chemistry-iron",
  "chemistry-2015-q5": "chemistry-metals-sodium",
  "chemistry-2015-q6": "chemistry-alkanols",
  "chemistry-2015-q7": "chemistry-atomic",
  "chemistry-2015-q8": "chemistry-alkanols",
  "chemistry-2015-q9": "chemistry-titration",
  "chemistry-2015-q10": "chemistry-energetics",
  "chemistry-2015-q11": "chemistry-alkanals-alkanones",
  "chemistry-2015-q12": "chemistry-tin",
  "chemistry-2015-q13": "chemistry-alkanoates-soaps",
  "chemistry-2015-q14": "chemistry-atomic",
  "chemistry-2015-q15": "chemistry-separation-extension",
  "chemistry-2015-q16": "chemistry-organic-foundations",
  "chemistry-2015-q17": "chemistry-matter",
  "chemistry-2015-q18": "chemistry-equilibrium",
  "chemistry-2015-q19": "chemistry-carbohydrates",
  "chemistry-2015-q20": "chemistry-redox"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2015-q21": "chemistry-alkanes",
  "chemistry-2015-q22": "chemistry-alkanols",
  "chemistry-2015-q23": "chemistry-industry",
  "chemistry-2015-q24": "chemistry-acids-bases",
  "chemistry-2015-q25": "chemistry-nuclear-basics",
  "chemistry-2015-q26": "chemistry-metals-sodium",
  "chemistry-2015-q27": "chemistry-redox",
  "chemistry-2015-q28": "chemistry-water-solubility",
  "chemistry-2015-q29": "chemistry-nitrogen",
  "chemistry-2015-q30": "chemistry-industry",
  "chemistry-2015-q31": "chemistry-gases",
  "chemistry-2015-q32": "chemistry-electrolysis",
  "chemistry-2015-q33": "chemistry-proteins-enzymes",
  "chemistry-2015-q34": "chemistry-periodic",
  "chemistry-2015-q35": "chemistry-matter",
  "chemistry-2015-q36": "chemistry-carbon",
  "chemistry-2015-q37": "chemistry-hydrogen-oxygen",
  "chemistry-2015-q38": "chemistry-titration",
  "chemistry-2015-q39": "chemistry-electrolysis",
  "chemistry-2015-q40": "chemistry-sulfur"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2015-q41": "chemistry-water-solubility",
  "chemistry-2015-q42": "chemistry-energetics",
  "chemistry-2015-q43": "chemistry-bonding",
  "chemistry-2015-q44": "chemistry-equilibrium",
  "chemistry-2015-q45": "chemistry-halogens",
  "chemistry-2015-q46": "chemistry-alkanoates-soaps",
  "chemistry-2015-q47": "chemistry-iron",
  "chemistry-2015-q48": "chemistry-alkanes",
  "chemistry-2015-q49": "chemistry-acids-bases",
  "chemistry-2015-q50": "chemistry-polymer-materials"
});

// Partial 2016 candidate Q21–28.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2016-q21": "chemistry-alkanes",
  "chemistry-2016-q22": "chemistry-equilibrium",
  "chemistry-2016-q23": "chemistry-water-solubility",
  "chemistry-2016-q24": "chemistry-mole",
  "chemistry-2016-q25": "chemistry-nuclear-basics",
  "chemistry-2016-q26": "chemistry-metals-sodium",
  "chemistry-2016-q27": "chemistry-environmental-pollution",
  "chemistry-2016-q28": "chemistry-matter"
});

// 2016 candidate Q1–20.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2016-q1": "chemistry-organic-foundations",
  "chemistry-2016-q2": "chemistry-redox",
  "chemistry-2016-q3": "chemistry-electrolysis",
  "chemistry-2016-q4": "chemistry-iron",
  "chemistry-2016-q5": "chemistry-proteins-enzymes",
  "chemistry-2016-q6": "chemistry-alkanols",
  "chemistry-2016-q7": "chemistry-halogens",
  "chemistry-2016-q8": "chemistry-alkanes",
  "chemistry-2016-q9": "chemistry-iron",
  "chemistry-2016-q10": "chemistry-polymer-materials",
  "chemistry-2016-q11": "chemistry-separation",
  "chemistry-2016-q12": "chemistry-separation",
  "chemistry-2016-q13": "chemistry-organic-foundations",
  "chemistry-2016-q14": "chemistry-carbon",
  "chemistry-2016-q15": "chemistry-alkanols",
  "chemistry-2016-q16": "chemistry-industry",
  "chemistry-2016-q17": "chemistry-atomic",
  "chemistry-2016-q18": "chemistry-acids-bases",
  "chemistry-2016-q19": "chemistry-carbohydrates",
  "chemistry-2016-q20": "chemistry-alkanals-alkanones"
});

// 2016 candidate Q31, Q33–48 and Q50.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2016-q31": "chemistry-acids-bases",
  "chemistry-2016-q33": "chemistry-periodic",
  "chemistry-2016-q34": "chemistry-tin",
  "chemistry-2016-q35": "chemistry-sulfur",
  "chemistry-2016-q36": "chemistry-titration",
  "chemistry-2016-q37": "chemistry-carbon",
  "chemistry-2016-q38": "chemistry-alkanols",
  "chemistry-2016-q39": "chemistry-reaction-rates",
  "chemistry-2016-q40": "chemistry-atomic",
  "chemistry-2016-q41": "chemistry-nitrogen",
  "chemistry-2016-q42": "chemistry-atomic",
  "chemistry-2016-q43": "chemistry-iron",
  "chemistry-2016-q44": "chemistry-acids-bases",
  "chemistry-2016-q45": "chemistry-matter",
  "chemistry-2016-q46": "chemistry-atomic",
  "chemistry-2016-q47": "chemistry-electrolysis",
  "chemistry-2016-q48": "chemistry-nuclear-basics",
  "chemistry-2016-q50": "chemistry-energetics"
});

// 2016 candidate graph questions.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2016-q29": "chemistry-energetics",
  "chemistry-2016-q30": "chemistry-energetics",
  "chemistry-2016-q32": "chemistry-titration",
  "chemistry-2016-q49": "chemistry-gases"
});

// Partial 2017 candidate intake.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2017-q1": "chemistry-separation",
  "chemistry-2017-q2": "chemistry-gases",
  "chemistry-2017-q3": "chemistry-metals-sodium",
  "chemistry-2017-q4": "chemistry-alkanoates-soaps",
  "chemistry-2017-q5": "chemistry-alkanes",
  "chemistry-2017-q6": "chemistry-energetics",
  "chemistry-2017-q7": "chemistry-bonding",
  "chemistry-2017-q8": "chemistry-water-solubility",
  "chemistry-2017-q9": "chemistry-reaction-rates",
  "chemistry-2017-q10": "chemistry-environmental-pollution",
  "chemistry-2017-q11": "chemistry-gases",
  "chemistry-2017-q13": "chemistry-water-solubility",
  "chemistry-2017-q14": "chemistry-electrolysis",
  "chemistry-2017-q15": "chemistry-nitrogen",
  "chemistry-2017-q16": "chemistry-water-solubility",
  "chemistry-2017-q17": "chemistry-salts",
  "chemistry-2017-q18": "chemistry-organic-foundations",
  "chemistry-2017-q19": "chemistry-tin",
  "chemistry-2017-q20": "chemistry-alkanols",
  "chemistry-2017-q21": "chemistry-redox",
  "chemistry-2017-q22": "chemistry-iron",
  "chemistry-2017-q23": "chemistry-organic-foundations",
  "chemistry-2017-q24": "chemistry-aluminium",
  "chemistry-2017-q25": "chemistry-copper-alloys",
  "chemistry-2017-q26": "chemistry-alkenes",
  "chemistry-2017-q27": "chemistry-gases",
  "chemistry-2017-q28": "chemistry-nuclear-basics",
  "chemistry-2017-q31": "chemistry-alkanols",
  "chemistry-2017-q32": "chemistry-alkenes",
  "chemistry-2017-q33": "chemistry-matter",
  "chemistry-2017-q34": "chemistry-nitrogen",
  "chemistry-2017-q35": "chemistry-acids-bases",
  "chemistry-2017-q36": "chemistry-bonding",
  "chemistry-2017-q37": "chemistry-electrolysis",
  "chemistry-2017-q38": "chemistry-proteins-enzymes"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2017-q39": "chemistry-equilibrium"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2017-q40": "chemistry-nuclear-basics"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2017-q12": "chemistry-proteins-enzymes"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2017-q29": "chemistry-sulfur"});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2017-q30": "chemistry-sulfur"});

// 2018 candidate intake.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2018-q1": "chemistry-separation",
  "chemistry-2018-q2": "chemistry-reaction-rates",
  "chemistry-2018-q3": "chemistry-redox",
  "chemistry-2018-q4": "chemistry-iron",
  "chemistry-2018-q5": "chemistry-water-solubility",
  "chemistry-2018-q6": "chemistry-atomic",
  "chemistry-2018-q7": "chemistry-alkanoates-soaps",
  "chemistry-2018-q8": "chemistry-alkenes",
  "chemistry-2018-q9": "chemistry-equilibrium",
  "chemistry-2018-q10": "chemistry-metals-sodium",
  "chemistry-2018-q11": "chemistry-electrolysis",
  "chemistry-2018-q12": "chemistry-qualitative-tests",
  "chemistry-2018-q13": "chemistry-titration",
  "chemistry-2018-q14": "chemistry-carbon",
  "chemistry-2018-q15": "chemistry-redox",
  "chemistry-2018-q16": "chemistry-periodic",
  "chemistry-2018-q17": "chemistry-matter",
  "chemistry-2018-q18": "chemistry-water-solubility",
  "chemistry-2018-q19": "chemistry-environmental-pollution",
  "chemistry-2018-q20": "chemistry-atomic",
  "chemistry-2018-q21": "chemistry-gases",
  "chemistry-2018-q24": "chemistry-alkenes",
  "chemistry-2018-q25": "chemistry-alkynes",
  "chemistry-2018-q26": "chemistry-salts",
  "chemistry-2018-q27": "chemistry-carbohydrates",
  "chemistry-2018-q28": "chemistry-nitrogen",
  "chemistry-2018-q30": "chemistry-mole",
  "chemistry-2018-q32": "chemistry-bonding",
  "chemistry-2018-q33": "chemistry-nitrogen",
  "chemistry-2018-q34": "chemistry-copper-alloys",
  "chemistry-2018-q35": "chemistry-carbohydrates",
  "chemistry-2018-q36": "chemistry-earth-spheres",
  "chemistry-2018-q37": "chemistry-atomic",
  "chemistry-2018-q38": "chemistry-benzene",
  "chemistry-2018-q39": "chemistry-alkanoic-acids",
  "chemistry-2018-q40": "chemistry-alkenes",
  "chemistry-2018-q22": "chemistry-energetics",
  "chemistry-2018-q23": "chemistry-alkanoates-soaps",
  "chemistry-2018-q31": "chemistry-mole"
});

// 2019 candidate intake.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2019-q1": "chemistry-polymer-materials",
  "chemistry-2019-q2": "chemistry-acids-bases",
  "chemistry-2019-q3": "chemistry-alkanes",
  "chemistry-2019-q4": "chemistry-alkynes",
  "chemistry-2019-q5": "chemistry-separation",
  "chemistry-2019-q6": "chemistry-atomic",
  "chemistry-2019-q7": "chemistry-gases",
  "chemistry-2019-q8": "chemistry-mole",
  "chemistry-2019-q9": "chemistry-alkanals-alkanones",
  "chemistry-2019-q10": "chemistry-earth-spheres",
  "chemistry-2019-q11": "chemistry-redox",
  "chemistry-2019-q12": "chemistry-water-solubility",
  "chemistry-2019-q13": "chemistry-mole",
  "chemistry-2019-q14": "chemistry-atomic",
  "chemistry-2019-q15": "chemistry-electrolysis",
  "chemistry-2019-q16": "chemistry-salts",
  "chemistry-2019-q17": "chemistry-reaction-rates",
  "chemistry-2019-q18": "chemistry-industry",
  "chemistry-2019-q19": "chemistry-industry",
  "chemistry-2019-q20": "chemistry-electrolysis",
  "chemistry-2019-q21": "chemistry-copper-alloys",
  "chemistry-2019-q22": "chemistry-alkanals-alkanones",
  "chemistry-2019-q23": "chemistry-carbohydrates",
  "chemistry-2019-q24": "chemistry-atomic",
  "chemistry-2019-q25": "chemistry-gases",
  "chemistry-2019-q26": "chemistry-reaction-rates",
  "chemistry-2019-q27": "chemistry-hydrogen-oxygen",
  "chemistry-2019-q28": "chemistry-bonding",
  "chemistry-2019-q29": "chemistry-bonding",
  "chemistry-2019-q30": "chemistry-alkenes",
  "chemistry-2019-q31": "chemistry-energetics",
  "chemistry-2019-q32": "chemistry-hydrogen-oxygen",
  "chemistry-2019-q33": "chemistry-alkanoates-soaps",
  "chemistry-2019-q34": "chemistry-aluminium",
  "chemistry-2019-q35": "chemistry-alkanols",
  "chemistry-2019-q36": "chemistry-gases",
  "chemistry-2019-q37": "chemistry-qualitative-tests"
});

// 2020 candidate intake.
Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2020-q1": "chemistry-alkenes",
  "chemistry-2020-q2": "chemistry-mole",
  "chemistry-2020-q3": "chemistry-iron",
  "chemistry-2020-q4": "chemistry-water-solubility",
  "chemistry-2020-q5": "chemistry-separation",
  "chemistry-2020-q6": "chemistry-hydrogen-oxygen",
  "chemistry-2020-q7": "chemistry-gases",
  "chemistry-2020-q8": "chemistry-separation",
  "chemistry-2020-q9": "chemistry-separation",
  "chemistry-2020-q10": "chemistry-gases",
  "chemistry-2020-q11": "chemistry-alkanals-alkanones",
  "chemistry-2020-q12": "chemistry-hydrogen-oxygen",
  "chemistry-2020-q13": "chemistry-earth-spheres",
  "chemistry-2020-q14": "chemistry-gases",
  "chemistry-2020-q15": "chemistry-qualitative-tests",
  "chemistry-2020-q16": "chemistry-gases",
  "chemistry-2020-q17": "chemistry-halogens",
  "chemistry-2020-q18": "chemistry-gases",
  "chemistry-2020-q19": "chemistry-gases",
  "chemistry-2020-q20": "chemistry-electrolysis",
  "chemistry-2020-q21": "chemistry-mole",
  "chemistry-2020-q22": "chemistry-energetics",
  "chemistry-2020-q23": "chemistry-water-solubility",
  "chemistry-2020-q24": "chemistry-nuclear-basics",
  "chemistry-2020-q25": "chemistry-alkanals-alkanones",
  "chemistry-2020-q26": "chemistry-redox",
  "chemistry-2020-q27": "chemistry-alkenes",
  "chemistry-2020-q28": "chemistry-copper-alloys",
  "chemistry-2020-q29": "chemistry-atomic",
  "chemistry-2020-q30": "chemistry-nitrogen",
  "chemistry-2020-q31": "chemistry-titration",
  "chemistry-2020-q32": "chemistry-alkanals-alkanones",
  "chemistry-2020-q33": "chemistry-electrolysis",
  "chemistry-2020-q34": "chemistry-electrolysis",
  "chemistry-2020-q35": "chemistry-alkynes",
  "chemistry-2020-q36": "chemistry-atomic",
  "chemistry-2020-q37": "chemistry-atomic",
  "chemistry-2020-q38": "chemistry-electrolysis",
  "chemistry-2020-q39": "chemistry-gases",
  "chemistry-2020-q40": "chemistry-water-solubility"
});

// Reviewed repeated copper electrolysis questions.
Object.assign(window.TEACH_TOPICS.chemistry.repeats, {
  "chemistry-2014-q24": "chemistry-copper-two-plus-10g-charge",
  "chemistry-2020-q38": "chemistry-copper-two-plus-10g-charge",
  "chemistry-2014-q25": "chemistry-copper-two-plus-quarter-mole-faradays",
  "chemistry-2020-q20": "chemistry-copper-two-plus-quarter-mole-faradays",
  "chemistry-2019-q20": "chemistry-copper-two-plus-half-faraday-mass",
  "chemistry-2020-q34": "chemistry-copper-two-plus-half-faraday-mass"
});

// Reviewed repeated 2015–2016 test points.
Object.assign(window.TEACH_TOPICS.chemistry.repeats, {
  "chemistry-2015-q6": "chemistry-propanol-copper-dehydrogenation",
  "chemistry-2016-q6": "chemistry-propanol-copper-dehydrogenation",
  "chemistry-2015-q12": "chemistry-tin-ore-magnetic-separation",
  "chemistry-2016-q34": "chemistry-tin-ore-magnetic-separation",
  "chemistry-2015-q45": "chemistry-chlorine-drying-agents",
  "chemistry-2016-q7": "chemistry-chlorine-drying-agents",
  "chemistry-2015-q50": "chemistry-nylon-66-acid-monomer",
  "chemistry-2016-q10": "chemistry-nylon-66-acid-monomer"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {"chemistry-2018-q29": "chemistry-water-solubility"});
Object.assign(window.TEACH_TOPICS.chemistry.repeats, {
  "chemistry-2015-q28": "chemistry-bottled-mineral-water-use",
  "chemistry-2016-q23": "chemistry-bottled-mineral-water-use"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2021-q1": "chemistry-equilibrium",
  "chemistry-2021-q2": "chemistry-alkanols",
  "chemistry-2021-q3": "chemistry-alkynes",
  "chemistry-2021-q4": "chemistry-acids-bases",
  "chemistry-2021-q5": "chemistry-electrolysis",
  "chemistry-2021-q6": "chemistry-town-water",
  "chemistry-2021-q7": "chemistry-alkenes",
  "chemistry-2021-q8": "chemistry-energetics",
  "chemistry-2021-q9": "chemistry-energetics",
  "chemistry-2021-q10": "chemistry-gases",
  "chemistry-2021-q11": "chemistry-atomic-models-quantum",
  "chemistry-2021-q12": "chemistry-town-water",
  "chemistry-2021-q13": "chemistry-acids-bases",
  "chemistry-2021-q14": "chemistry-electrolysis",
  "chemistry-2021-q15": "chemistry-equilibrium",
  "chemistry-2021-q16": "chemistry-organic-foundations",
  "chemistry-2021-q17": "chemistry-redox",
  "chemistry-2021-q18": "chemistry-alkanals-alkanones",
  "chemistry-2021-q19": "chemistry-equilibrium",
  "chemistry-2021-q20": "chemistry-energetics",
  "chemistry-2021-q21": "chemistry-equilibrium",
  "chemistry-2021-q22": "chemistry-equilibrium",
  "chemistry-2021-q23": "chemistry-copper-alloys",
  "chemistry-2021-q24": "chemistry-qualitative-tests",
  "chemistry-2021-q25": "chemistry-gas-measurements",
  "chemistry-2021-q26": "chemistry-alkanoates-soaps",
  "chemistry-2021-q27": "chemistry-copper-alloys",
  "chemistry-2021-q28": "chemistry-mole",
  "chemistry-2021-q29": "chemistry-gases",
  "chemistry-2021-q30": "chemistry-environmental-pollution",
  "chemistry-2021-q31": "chemistry-gas-measurements",
  "chemistry-2021-q32": "chemistry-hydrogen-oxygen",
  "chemistry-2021-q33": "chemistry-qualitative-tests",
  "chemistry-2021-q34": "chemistry-titration",
  "chemistry-2021-q35": "chemistry-gas-measurements",
  "chemistry-2021-q36": "chemistry-town-water",
  "chemistry-2021-q37": "chemistry-sulfur",
  "chemistry-2021-q38": "chemistry-petroleum",
  "chemistry-2021-q39": "chemistry-gas-measurements",
  "chemistry-2021-q40": "chemistry-hydrogen-oxygen"
});

Object.assign(window.TEACH_TOPICS.chemistry.repeats, {
  "chemistry-2001-q48": "chemistry-glycerol-trihydric-alkanol",
  "chemistry-2021-q2": "chemistry-glycerol-trihydric-alkanol",
  "chemistry-2021-q3": "chemistry-terminal-alkyne-copper-test",
  "chemistry-2021-q10": "chemistry-gas-wall-collisions",
  "chemistry-2010-q20": "chemistry-methyl-orange-alkaline-yellow",
  "chemistry-2021-q13": "chemistry-methyl-orange-alkaline-yellow",
  "chemistry-2018-q34": "chemistry-copper-wire-ductility",
  "chemistry-2021-q23": "chemistry-copper-wire-ductility",
  "chemistry-2010-q37": "chemistry-calcium-orange-red-flame",
  "chemistry-2020-q15": "chemistry-calcium-orange-red-flame",
  "chemistry-2021-q24": "chemistry-calcium-orange-red-flame"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2022-q1": "chemistry-periodic",
  "chemistry-2022-q2": "chemistry-separation",
  "chemistry-2022-q3": "chemistry-alkynes",
  "chemistry-2022-q4": "chemistry-benzene",
  "chemistry-2022-q5": "chemistry-alkenes",
  "chemistry-2022-q6": "chemistry-polymer-materials",
  "chemistry-2022-q7": "chemistry-hydrogen-oxygen",
  "chemistry-2022-q8": "chemistry-mole",
  "chemistry-2022-q9": "chemistry-hydrogen-oxygen",
  "chemistry-2022-q10": "chemistry-alkanols",
  "chemistry-2022-q11": "chemistry-equilibrium",
  "chemistry-2022-q12": "chemistry-electrolysis",
  "chemistry-2022-q13": "chemistry-matter",
  "chemistry-2022-q14": "chemistry-atomic-models-quantum",
  "chemistry-2022-q15": "chemistry-environmental-pollution",
  "chemistry-2022-q16": "chemistry-electrolysis",
  "chemistry-2022-q17": "chemistry-hydrogen-oxygen",
  "chemistry-2022-q18": "chemistry-atomic-models-quantum",
  "chemistry-2022-q19": "chemistry-environmental-pollution",
  "chemistry-2022-q20": "chemistry-halogens",
  "chemistry-2022-q21": "chemistry-electrolysis",
  "chemistry-2022-q22": "chemistry-mole",
  "chemistry-2022-q23": "chemistry-atomic-models-quantum",
  "chemistry-2022-q24": "chemistry-acids-bases",
  "chemistry-2022-q25": "chemistry-alkanoates-soaps",
  "chemistry-2022-q26": "chemistry-acids-bases",
  "chemistry-2022-q27": "chemistry-qualitative-tests",
  "chemistry-2022-q28": "chemistry-gas-measurements",
  "chemistry-2022-q29": "chemistry-electrolysis",
  "chemistry-2022-q30": "chemistry-mole",
  "chemistry-2022-q31": "chemistry-alkanals-alkanones",
  "chemistry-2022-q32": "chemistry-atomic-models-quantum",
  "chemistry-2022-q33": "chemistry-organic-foundations",
  "chemistry-2022-q34": "chemistry-polymer-materials",
  "chemistry-2022-q35": "chemistry-organic-foundations",
  "chemistry-2022-q36": "chemistry-redox",
  "chemistry-2022-q37": "chemistry-electrolysis",
  "chemistry-2022-q38": "chemistry-redox",
  "chemistry-2022-q39": "chemistry-polymer-materials",
  "chemistry-2022-q40": "chemistry-alkanes"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2023-q1": "chemistry-separation",
  "chemistry-2023-q2": "chemistry-hydrogen-oxygen",
  "chemistry-2023-q3": "chemistry-environmental-pollution",
  "chemistry-2023-q4": "chemistry-redox",
  "chemistry-2023-q5": "chemistry-energetics",
  "chemistry-2023-q6": "chemistry-electrolysis",
  "chemistry-2023-q7": "chemistry-atomic-models-quantum",
  "chemistry-2023-q8": "chemistry-periodic",
  "chemistry-2023-q9": "chemistry-gases",
  "chemistry-2023-q10": "chemistry-reaction-rates",
  "chemistry-2023-q11": "chemistry-redox",
  "chemistry-2023-q12": "chemistry-separation",
  "chemistry-2023-q13": "chemistry-energetics",
  "chemistry-2023-q14": "chemistry-electrolysis",
  "chemistry-2023-q15": "chemistry-reaction-rates",
  "chemistry-2023-q16": "chemistry-iron",
  "chemistry-2023-q17": "chemistry-electrolysis",
  "chemistry-2023-q18": "chemistry-electrolysis",
  "chemistry-2023-q19": "chemistry-alkanoates-soaps",
  "chemistry-2023-q20": "chemistry-alkynes",
  "chemistry-2023-q21": "chemistry-alkynes",
  "chemistry-2023-q22": "chemistry-alkanols",
  "chemistry-2023-q23": "chemistry-polymer-materials",
  "chemistry-2023-q24": "chemistry-metals-sodium",
  "chemistry-2023-q25": "chemistry-alkanols",
  "chemistry-2023-q26": "chemistry-atomic-models-quantum",
  "chemistry-2023-q27": "chemistry-alkanols",
  "chemistry-2023-q28": "chemistry-periodic",
  "chemistry-2023-q29": "chemistry-electrolysis",
  "chemistry-2023-q30": "chemistry-equations",
  "chemistry-2023-q31": "chemistry-environmental-pollution",
  "chemistry-2023-q32": "chemistry-alkanes",
  "chemistry-2023-q33": "chemistry-alkanols",
  "chemistry-2023-q34": "chemistry-alkanoates-soaps",
  "chemistry-2023-q35": "chemistry-bonding",
  "chemistry-2023-q36": "chemistry-alkenes",
  "chemistry-2023-q37": "chemistry-alkanoates-soaps",
  "chemistry-2023-q38": "chemistry-mole",
  "chemistry-2023-q39": "chemistry-gas-measurements",
  "chemistry-2023-q40": "chemistry-electrolysis"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2024-q1": "chemistry-alkanoates-soaps",
  "chemistry-2024-q2": "chemistry-redox",
  "chemistry-2024-q3": "chemistry-alkanes",
  "chemistry-2024-q4": "chemistry-atomic-models-quantum",
  "chemistry-2024-q5": "chemistry-halogens",
  "chemistry-2024-q6": "chemistry-qualitative-tests",
  "chemistry-2024-q7": "chemistry-town-water",
  "chemistry-2024-q8": "chemistry-nitrogen",
  "chemistry-2024-q9": "chemistry-nuclear-basics",
  "chemistry-2024-q10": "chemistry-alkynes",
  "chemistry-2024-q11": "chemistry-alkanes",
  "chemistry-2024-q12": "chemistry-titration",
  "chemistry-2024-q13": "chemistry-mole",
  "chemistry-2024-q14": "chemistry-separation",
  "chemistry-2024-q15": "chemistry-alkenes",
  "chemistry-2024-q16": "chemistry-electrolysis",
  "chemistry-2024-q17": "chemistry-electrolysis",
  "chemistry-2024-q18": "chemistry-polymer-materials",
  "chemistry-2024-q19": "chemistry-acids-bases",
  "chemistry-2024-q20": "chemistry-alkanols",
  "chemistry-2024-q21": "chemistry-bonding",
  "chemistry-2024-q22": "chemistry-alkanols",
  "chemistry-2024-q23": "chemistry-separation",
  "chemistry-2024-q24": "chemistry-atomic-models-quantum",
  "chemistry-2024-q25": "chemistry-titration",
  "chemistry-2024-q26": "chemistry-mole",
  "chemistry-2024-q27": "chemistry-town-water",
  "chemistry-2024-q28": "chemistry-sulfur",
  "chemistry-2024-q29": "chemistry-redox",
  "chemistry-2024-q30": "chemistry-salts",
  "chemistry-2024-q31": "chemistry-gases",
  "chemistry-2024-q32": "chemistry-benzene",
  "chemistry-2024-q33": "chemistry-reaction-rates",
  "chemistry-2024-q34": "chemistry-alkanoic-acids",
  "chemistry-2024-q35": "chemistry-sulfur",
  "chemistry-2024-q36": "chemistry-qualitative-tests",
  "chemistry-2024-q37": "chemistry-bonding",
  "chemistry-2024-q38": "chemistry-atomic-models-quantum",
  "chemistry-2024-q39": "chemistry-separation",
  "chemistry-2024-q40": "chemistry-gas-measurements"
});

Object.assign(window.TEACH_TOPICS.chemistry.of, {
  "chemistry-2025-q1": "chemistry-mole",
  "chemistry-2025-q2": "chemistry-hydrogen-oxygen",
  "chemistry-2025-q3": "chemistry-atomic-models-quantum",
  "chemistry-2025-q4": "chemistry-alkanoates-soaps",
  "chemistry-2025-q5": "chemistry-alkanols",
  "chemistry-2025-q6": "chemistry-alkynes",
  "chemistry-2025-q7": "chemistry-alkanoic-acids",
  "chemistry-2025-q8": "chemistry-redox",
  "chemistry-2025-q9": "chemistry-alkanoates-soaps",
  "chemistry-2025-q10": "chemistry-alkanoic-acids",
  "chemistry-2025-q11": "chemistry-alkanoates-soaps",
  "chemistry-2025-q12": "chemistry-organic-foundations",
  "chemistry-2025-q13": "chemistry-gas-measurements",
  "chemistry-2025-q14": "chemistry-gas-measurements",
  "chemistry-2025-q15": "chemistry-bonding",
  "chemistry-2025-q16": "chemistry-redox",
  "chemistry-2025-q17": "chemistry-polymer-materials",
  "chemistry-2025-q18": "chemistry-matter",
  "chemistry-2025-q19": "chemistry-halogens",
  "chemistry-2025-q20": "chemistry-electrolysis",
  "chemistry-2025-q21": "chemistry-electrolysis",
  "chemistry-2025-q22": "chemistry-aluminium",
  "chemistry-2025-q23": "chemistry-environmental-pollution",
  "chemistry-2025-q24": "chemistry-town-water",
  "chemistry-2025-q25": "chemistry-nuclear-basics",
  "chemistry-2025-q26": "chemistry-redox",
  "chemistry-2025-q27": "chemistry-hydrogen-oxygen",
  "chemistry-2025-q28": "chemistry-alkanols",
  "chemistry-2025-q29": "chemistry-acids-bases",
  "chemistry-2025-q30": "chemistry-alkanes",
  "chemistry-2025-q31": "chemistry-alkanols",
  "chemistry-2025-q32": "chemistry-matter",
  "chemistry-2025-q33": "chemistry-matter",
  "chemistry-2025-q34": "chemistry-periodic",
  "chemistry-2025-q35": "chemistry-tin",
  "chemistry-2025-q36": "chemistry-copper-alloys",
  "chemistry-2025-q37": "chemistry-electrolysis",
  "chemistry-2025-q38": "chemistry-organic-foundations",
  "chemistry-2025-q39": "chemistry-qualitative-tests",
  "chemistry-2025-q40": "chemistry-energetics"
});

Object.assign(window.TEACH_TOPICS.chemistry.repeats, {
  "chemistry-2022-q2": "chemistry-deliquescent-drying-use",
  "chemistry-2023-q1": "chemistry-deliquescent-drying-use",
  "chemistry-2022-q14": "chemistry-neon-isoelectronic-ions",
  "chemistry-2023-q7": "chemistry-neon-isoelectronic-ions",
  "chemistry-2022-q29": "chemistry-copper-quarter-mole-charge",
  "chemistry-2023-q18": "chemistry-copper-quarter-mole-charge",
  "chemistry-2024-q17": "chemistry-copper-quarter-mole-charge",
  "chemistry-2021-q33": "chemistry-silver-chloride-test",
  "chemistry-2022-q27": "chemistry-silver-chloride-test",
  "chemistry-2022-q30": "chemistry-ethyne-molecular-mass-composition",
  "chemistry-2023-q38": "chemistry-ethyne-molecular-mass-composition",
  "chemistry-2022-q34": "chemistry-ethene-addition-polymerisation",
  "chemistry-2024-q18": "chemistry-ethene-addition-polymerisation",
  "chemistry-2023-q20": "chemistry-ethyne-cyclotrimerisation-benzene",
  "chemistry-2024-q10": "chemistry-ethyne-cyclotrimerisation-benzene",
  "chemistry-2023-q36": "chemistry-alkene-lowest-double-bond-locant",
  "chemistry-2024-q15": "chemistry-alkene-lowest-double-bond-locant",
  "chemistry-2023-q39": "chemistry-combined-gas-laws",
  "chemistry-2024-q40": "chemistry-combined-gas-laws",
  "chemistry-2021-q5": "chemistry-brine-anode-material",
  "chemistry-2024-q16": "chemistry-brine-anode-material",
  "chemistry-2023-q19": "chemistry-glycerol-saponification-product",
  "chemistry-2025-q9": "chemistry-glycerol-saponification-product"
});
