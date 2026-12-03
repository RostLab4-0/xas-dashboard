const state = {
  manifest: null,
  previews: null,
  files: [],
  rows: [],
  columns: [],
  xColumn: "",
  yColumns: [],
  fileSearch: "",
  zoom: 1,
  offset: 0,
};

const $ = (id) => document.getElementById(id);
const sourceSelect = $("source");
const yearSelect = $("year");
const tripSelect = $("trip");
const fileSelect = $("file");
const fileSearchInput = $("file-search");
const xSelect = $("x-column");
const yList = $("y-columns");
const colors = ["#36c2c7", "#e8a45d", "#b897ff", "#ee7187", "#79c77d", "#79aef2"];
const dataVersion = "7d01261";

function unique(values) { return [...new Set(values.filter(Boolean))]; }

function setOptions(select, values, selected) {
  select.replaceChildren(...values.map((value) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    option.selected = value === selected;
    return option;
  }));
}

function tripsFor(source, year) {
  return state.manifest.trips.filter((item) => item.source === source && item.year === year);
}

function currentTrip() { return tripsFor(sourceSelect.value, yearSelect.value).find((item) => item.trip === tripSelect.value); }

function currentFile() {
  const file = state.files.find((item) => item.relativePath === fileSelect.value);
  const trip = currentTrip();
  return file && trip ? { ...file, source: trip.source, year: trip.year, trip: trip.trip } : file;
}

function visibleFiles() {
  const query = state.fileSearch.trim().toLowerCase();
  return state.files.filter((file) => !query || file.relativePath.toLowerCase().includes(query));
}

function updateFilters() {
  const sources = unique(state.manifest.trips.map((item) => item.source));
  const source = sources.includes(sourceSelect.value) ? sourceSelect.value : sources[0];
  setOptions(sourceSelect, sources, source);
  const years = unique(state.manifest.trips.filter((item) => item.source === source).map((item) => item.year));
  const year = years.includes(yearSelect.value) ? yearSelect.value : years[0];
  setOptions(yearSelect, years, year);
  const trips = tripsFor(source, year);
  const trip = trips.some((item) => item.trip === tripSelect.value) ? tripSelect.value : trips[0]?.trip;
  setOptions(tripSelect, trips.map((item) => item.trip), trip);
  state.files = currentTrip()?.files ?? [];
  updateFileOptions();
}

function updateFileOptions() {
  const files = visibleFiles();
  const file = files.some((item) => item.relativePath === fileSelect.value) ? fileSelect.value : files[0]?.relativePath;
  setOptions(fileSelect, files.map((item) => item.relativePath), file);
  loadFile();
}

function loadFile() {
  const file = currentFile();
  const preview = file ? state.previews?.previews?.[file.relativePath] : null;
  state.rows = preview?.rows ?? [];
  state.columns = preview?.columns ?? file?.columns ?? [];
  state.xColumn = state.columns.includes(xSelect.value) ? xSelect.value : state.columns.find((name) => /energy|ener|x/i.test(name)) ?? state.columns[0] ?? "";
  setOptions(xSelect, state.columns, state.xColumn);
  state.yColumns = state.yColumns.filter((name) => state.columns.includes(name));
  if (!state.yColumns.length) state.yColumns = state.columns.filter((name) => /mu|it|i0|io|iref|foil|reference/i.test(name)).slice(0, 3);
  renderYColumns();
  state.zoom = 1;
  state.offset = 0;
  const previewText = preview ? `${state.rows.length} preview rows` : "metadata only; preview not published";
  $("file-summary").textContent = file ? `${file.format} · ${file.bytes.toLocaleString()} bytes · ${previewText} · ${state.columns.length} columns` : "No file selected";
  const previewCount = Object.keys(state.previews?.previews ?? {}).length;
  $("status").textContent = file ? `${state.manifest.summary.files.toLocaleString()} indexed files · ${previewCount} public previews · ${visibleFiles().length.toLocaleString()} shown` : "No file selected";
  updateSourceLink(file);
  [$("download-csv"), $("download-dat")].forEach((button) => { button.disabled = !file || !state.rows.length || !state.yColumns.length; });
  renderPlot();
}

function updateSourceLink(file) {
  const linkContainer = $("source-link");
  linkContainer.replaceChildren();
  if (!file) return;
  const link = document.createElement("a");
  link.href = `https://github.com/RostLab4-0/beamline-data/blob/main/Source/${file.relativePath.split("/").map(encodeURIComponent).join("/")}`;
  link.target = "_blank";
  link.rel = "noreferrer";
  link.textContent = "Open source file in the private archive (lab access required) ↗";
  linkContainer.append(link);
}

function renderYColumns() {
  yList.replaceChildren(...state.columns.map((name, index) => {
    const label = document.createElement("label");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.value = name;
    checkbox.checked = state.yColumns.includes(name);
    checkbox.addEventListener("change", () => {
      state.yColumns = [...yList.querySelectorAll("input:checked")].map((input) => input.value);
      renderPlot();
    });
    label.append(checkbox, document.createTextNode(name));
    label.dataset.color = colors[index % colors.length];
    return label;
  }));
}

function numericRows() {
  const xIndex = state.columns.indexOf(state.xColumn);
  const yIndexes = state.yColumns.map((name) => state.columns.indexOf(name));
  return state.rows.map((row) => ({ x: Number(row[xIndex]), ys: yIndexes.map((index) => Number(row[index])) })).filter((row) => Number.isFinite(row.x) && row.ys.some(Number.isFinite));
}

function renderPlot() {
  const svg = $("plot");
  const grid = $("grid");
  const lines = $("lines");
  const axes = $("axes");
  grid.replaceChildren(); lines.replaceChildren(); axes.replaceChildren();
  const points = numericRows();
  if (!points.length || !state.yColumns.length) {
    $("plot-note").textContent = state.rows.length ? "Select an x column and at least one y channel." : "This file is indexed, but its public preview is not included. Open the source file if you have lab access.";
    $("legend").replaceChildren();
    return;
  }
  $("plot-note").textContent = `${points.length} sampled points · solid lines show selected channels`;
  const width = 900, height = 460, pad = { left: 68, right: 22, top: 18, bottom: 48 };
  const xValues = points.map((point) => point.x);
  const allY = points.flatMap((point) => point.ys.filter(Number.isFinite));
  const xMin = Math.min(...xValues), xMax = Math.max(...xValues) || xMin + 1;
  const yMin = Math.min(...allY), yMax = Math.max(...allY) || yMin + 1;
  const span = (xMax - xMin) / state.zoom;
  const maxStart = Math.max(0, xMax - span);
  const start = Math.min(maxStart, xMin + state.offset * maxStart);
  const end = start + span;
  const x = (value) => pad.left + ((value - start) / (end - start)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - ((value - yMin) / (yMax - yMin || 1)) * (height - pad.top - pad.bottom);
  for (let i = 0; i <= 4; i += 1) {
    const yy = pad.top + i * ((height - pad.top - pad.bottom) / 4);
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", pad.left); line.setAttribute("x2", width - pad.right); line.setAttribute("y1", yy); line.setAttribute("y2", yy); line.setAttribute("class", "grid-line"); grid.append(line);
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text"); text.setAttribute("x", 8); text.setAttribute("y", yy + 4); text.setAttribute("class", "axis-label"); text.textContent = (yMax - (i / 4) * (yMax - yMin)).toPrecision(5); axes.append(text);
  }
  const axis = document.createElementNS("http://www.w3.org/2000/svg", "line"); axis.setAttribute("x1", pad.left); axis.setAttribute("x2", width - pad.right); axis.setAttribute("y1", height - pad.bottom); axis.setAttribute("y2", height - pad.bottom); axis.setAttribute("class", "axis-line"); axes.append(axis);
  const xLabel = document.createElementNS("http://www.w3.org/2000/svg", "text"); xLabel.setAttribute("x", width / 2); xLabel.setAttribute("y", height - 12); xLabel.setAttribute("text-anchor", "middle"); xLabel.setAttribute("class", "axis-label"); xLabel.textContent = state.xColumn; axes.append(xLabel);
  const legend = [];
  state.yColumns.forEach((name, seriesIndex) => {
    const index = state.columns.indexOf(name);
    let path = "";
    points.forEach((point) => {
      if (point.x < start || point.x > end) return;
      const value = point.ys[state.yColumns.indexOf(name)];
      if (!Number.isFinite(value)) return;
      path += `${path ? "L" : "M"}${x(point.x).toFixed(2)} ${y(value).toFixed(2)} `;
    });
    const element = document.createElementNS("http://www.w3.org/2000/svg", "path"); element.setAttribute("d", path); element.setAttribute("class", "data-line"); element.setAttribute("stroke", colors[index % colors.length]); lines.append(element);
    legend.push(`<span class="legend-item"><i class="legend-swatch" style="background:${colors[index % colors.length]}"></i>${name}</span>`);
  });
  $("legend").innerHTML = legend.join("");
}

function download(text, name, type) { const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([text], { type })); link.download = name; link.click(); URL.revokeObjectURL(link.href); }

function exportText(format) {
  const file = currentFile();
  if (!file || !state.rows.length || !state.yColumns.length) return;
  const indexes = [state.columns.indexOf(state.xColumn), ...state.yColumns.map((name) => state.columns.indexOf(name))];
  const header = [state.xColumn, ...state.yColumns];
  const rows = state.rows.map((row) => indexes.map((index) => row[index] ?? ""));
  const comments = [`# RostLab beamline archive preview`, `# Source: ${file.source}`, `# Year: ${file.year}`, `# Trip: ${file.trip}`, `# File: ${file.relativePath}`, `# Columns selected manually: ${header.join(", ")}`];
  const body = format === "csv" ? [header.join(","), ...rows.map((row) => row.map((value) => String(value).replaceAll(",", "")).join(","))].join("\n") : [...comments, `# ${header.join("  ")}`, ...rows.map((row) => row.join("  "))].join("\n");
  download(body + "\n", `${file.name || "spectrum"}.${format === "csv" ? "csv" : "dat"}`, format === "csv" ? "text/csv" : "text/plain");
}

async function start() {
  try {
    const [manifestResponse, previewResponse] = await Promise.all([fetch(`beamline-manifest.json?v=${dataVersion}`), fetch(`beamline-previews.json?v=${dataVersion}`)]);
    state.manifest = await manifestResponse.json(); state.previews = await previewResponse.json();
    updateFilters();
  } catch (error) { $("status").textContent = `Could not load archive index: ${error.message}`; $("status").classList.add("error"); }
}

[sourceSelect, yearSelect, tripSelect].forEach((select) => select.addEventListener("change", updateFilters));
fileSelect.addEventListener("change", loadFile);
fileSearchInput.addEventListener("input", () => { state.fileSearch = fileSearchInput.value; updateFileOptions(); });
xSelect.addEventListener("change", () => { state.xColumn = xSelect.value; renderPlot(); });
$("zoom-in").addEventListener("click", () => { state.zoom = Math.min(12, state.zoom * 1.35); renderPlot(); });
$("zoom-out").addEventListener("click", () => { state.zoom = Math.max(1, state.zoom / 1.35); state.offset = Math.min(state.offset, 1 - 1 / state.zoom); renderPlot(); });
$("pan-left").addEventListener("click", () => { state.offset = Math.max(0, state.offset - .12 / state.zoom); renderPlot(); });
$("pan-right").addEventListener("click", () => { state.offset = Math.min(Math.max(0, 1 - 1 / state.zoom), state.offset + .12 / state.zoom); renderPlot(); });
$("reset-view").addEventListener("click", () => { state.zoom = 1; state.offset = 0; renderPlot(); });
$("download-csv").addEventListener("click", () => exportText("csv"));
$("download-dat").addEventListener("click", () => exportText("dat"));
start();
