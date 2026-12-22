import Chart from "npm:chart.js@4.6.3/auto";

// Both the metrics page and the agreement traffic dialog use the global.
Object.assign(window, { Chart });
