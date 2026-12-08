const state = {
  manifest: null,
  previews: null,
  catalog: {},
  loadedPath: null,
  loadNumber: 0,
  scanData: null,
  emptyNote: "",
  files: [],
  rows: [],
  columns: [],
  xColumn: "",
  yColumns: [],
  fileSearch: "",
  plottableOnly: false,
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
const scanSelect = $("scan-block");
const yList = $("y-columns");
const colors = ["#007579", "#6250a4", "#a82d60", "#397134", "#225d97", "#b4471b"];
const dataVersion = "20261208";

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
  return state.files.filter((file) => (!query || file.name.toLowerCase().includes(query)) &&
    (!state.plottableOnly || state.catalog[file.relativePath] || state.previews.previews[file.relativePath]));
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
  if (!state.manifest) return;
  const files = visibleFiles();
  const file = files.some((item) => item.relativePath === fileSelect.value) ? fileSelect.value :
    (files.find((item) => state.catalog[item.relativePath]) ?? files.find((item) => state.previews.previews[item.relativePath]) ?? files[0])?.relativePath;
  setOptions(fileSelect, files.map((item) => item.relativePath), file);
  Array.from(fileSelect.options).forEach((option, index) => {
    const quality = state.catalog[option.value] ? "full scan data" : state.previews.previews[option.value] ? "sampled preview" : "metadata only";
    option.textContent = `${files[index].name} · ${quality}`;
  });
  const full = state.files.filter((item) => state.catalog[item.relativePath]).length;
  const sampled = state.files.filter((item) => !state.catalog[item.relativePath] && state.previews.previews[item.relativePath]).length;
  const total = state.files.length;
  const coverage = [full, sampled, total - full - sampled];
  const kinds = ["full data", "sampled", "metadata only"];
  const counts = coverage.map((count, i) => count ? `${count.toLocaleString()} ${kinds[i]}` : "").filter(Boolean);
  $("trip-coverage").textContent = full === total && total > 0 ? `Full scan data for all ${total.toLocaleString()} files.` : counts.join(" · ");
  Array.from($("coverage-bar").children).forEach((part, i) => { part.style.flexGrow = coverage[i]; });
  $("status").textContent = files.length === total ? "" : `${files.length.toLocaleString()} files match your filters.`;
  if (state.loadedPath !== fileSelect.value) loadFile();
}

async function loadFile() {
  const file = currentFile();
  const request = ++state.loadNumber;
  state.loadedPath = fileSelect.value;
  state.scanData = null;
  scanSelect.replaceChildren();
  $("scan-picker").hidden = true;
  $("retry-file").hidden = true;
  updateSourceLink(file);
  if (!file) {
    showTable(null, "No file selected", "Choose a file to see its measurements.");
    return;
  }
  const asset = state.catalog[file.relativePath];
  if (!asset) {
    const preview = state.previews.previews[file.relativePath];
    showTable(preview ?? {columns: file.columns}, preview ? `${preview.rows.length} sampled preview rows` : "Metadata only",
      "This file has no published measurements. Lab members can open the linked source file.");
    return;
  }
  showTable(null, "Loading full scan data…", "Reading the selected file’s measurements…");
  try {
    const response = await fetch(`scan-data/${asset}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    if (request !== state.loadNumber) return;
    state.scanData = data;
    scanSelect.add(new Option("Choose a scan block", ""));
    data.blocks.forEach((block, index) => {
      scanSelect.add(new Option(`Block ${index + 1} · #${block.scan} ${block.type} · ${block.rows.length} rows`, index));
    });
    $("scan-picker").hidden = data.blocks.length === 1;
    scanSelect.value = data.blocks.length === 1 ? "0" : "";
    selectScan();
  } catch (error) {
    if (request !== state.loadNumber) return;
    state.scanData = null;
    $("retry-file").hidden = false;
    showTable(null, "Could not load full scan data", `Download failed (${error.message}). Use Retry loading scan.`);
  }
}

function selectScan() {
  const block = state.scanData.blocks[scanSelect.value];
  if (!block) {
    showTable(null, `${state.scanData.blocks.length} recorded scan blocks`, "Choose a scan block above to plot or export it.");
    return;
  }
  showTable(block, `Scan #${block.scan} ${block.type} · ${block.rows.length} full-resolution rows`,
    "This scan block recorded no measurement rows. Choose another block to plot.");
}

function showTable(table, summary, emptyNote) {
  const file = currentFile();
  state.rows = table?.rows ?? [];
  state.columns = table?.columns ?? [];
  state.emptyNote = emptyNote;
  // Preserve the user's mapping until the next table has actually loaded.
  if (state.columns.length) {
    if (!state.columns.includes(state.xColumn)) state.xColumn = state.columns.find((name) => /energy/i.test(name)) ?? state.columns[0];
    state.yColumns = state.yColumns.filter((name) => state.columns.includes(name));
    if (!state.yColumns.length) state.yColumns = state.columns.filter((name) => /mu|it|i0|io|iref|foil|reference/i.test(name)).slice(0, 3);
  }
  setOptions(xSelect, state.columns, state.xColumn);
  renderYColumns();
  state.zoom = 1;
  state.offset = 0;
  $("plot-heading").textContent = file?.name ?? "Selected spectrum";
  $("file-summary").textContent = file ? `${file.format.toUpperCase()} · ${summary}${state.columns.length ? ` · ${state.columns.length} columns` : ""} · ${file.bytes.toLocaleString()} bytes` : summary;
  const kind = state.catalog[state.loadedPath] ? "scan" : "preview";
  $("download-csv").textContent = `Download ${kind} CSV`;
  $("download-dat").textContent = `Download ${kind} .dat (Demeter/Larch)`;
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
  link.textContent = "Private source file ↗";
  link.title = "Open the original file on GitHub (lab access required)";
  linkContainer.append(link);
}

function renderYColumns() {
  yList.replaceChildren(...state.columns.map((name) => {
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
    return label;
  }));
}

function numericRows() {
  const xIndex = state.columns.indexOf(state.xColumn);
  const yIndexes = state.yColumns.map((name) => state.columns.indexOf(name));
  return state.rows.map((row) => ({ x: row[xIndex] ?? NaN, ys: yIndexes.map((index) => row[index] ?? NaN) })).filter((row) => Number.isFinite(row.x) && row.ys.some(Number.isFinite));
}

function renderPlot() {
  const grid = $("grid");
  const lines = $("lines");
  const axes = $("axes");
  grid.replaceChildren(); lines.replaceChildren(); axes.replaceChildren();
  const points = numericRows();
  document.querySelectorAll(".exports button, .plot-actions button").forEach((button) => { button.disabled = !points.length; });
  $("plot-empty").hidden = points.length > 0;
  if (!points.length || !state.yColumns.length) {
    $("plot-empty").textContent = state.rows.length ? "Choose at least one numeric Y channel below to draw the spectrum." : state.emptyNote;
    $("plot-note").textContent = "";
    $("legend").replaceChildren();
    return;
  }
  $("plot-note").textContent = `${points.length.toLocaleString()} ${state.scanData ? "full-resolution" : "sampled"} points`;
  const plot = $("plot");
  const width = plot.clientWidth, height = plot.clientHeight;
  plot.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const pad = { left: 66, right: 32, top: 16, bottom: 48 };
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (const point of points) {
    xMin = Math.min(xMin, point.x); xMax = Math.max(xMax, point.x);
    for (const value of point.ys) {
      if (!Number.isFinite(value)) continue;
      yMin = Math.min(yMin, value); yMax = Math.max(yMax, value);
    }
  }
  const span = (xMax - xMin || 1) / state.zoom;
  const start = xMin + state.offset * Math.max(0, xMax - xMin - span);
  const end = start + span;
  const x = (value) => pad.left + ((value - start) / (end - start)) * (width - pad.left - pad.right);
  const y = (value) => height - pad.bottom - ((value - yMin) / (yMax - yMin || 1)) * (height - pad.top - pad.bottom);
  const xIntervals = width < 420 ? 2 : 4;
  for (let i = 0; i <= 4; i += 1) {
    const yy = pad.top + i * ((height - pad.top - pad.bottom) / 4);
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", pad.left); line.setAttribute("x2", width - pad.right); line.setAttribute("y1", yy); line.setAttribute("y2", yy); line.setAttribute("class", "grid-line"); grid.append(line);
    const text = document.createElementNS("http://www.w3.org/2000/svg", "text"); text.setAttribute("x", 8); text.setAttribute("y", yy + 4); text.setAttribute("class", "axis-label"); text.textContent = (yMax - (i / 4) * (yMax - yMin)).toPrecision(5); axes.append(text);
  }
  const axis = document.createElementNS("http://www.w3.org/2000/svg", "line"); axis.setAttribute("x1", pad.left); axis.setAttribute("x2", width - pad.right); axis.setAttribute("y1", height - pad.bottom); axis.setAttribute("y2", height - pad.bottom); axis.setAttribute("class", "axis-line"); axes.append(axis);
  const xLabel = document.createElementNS("http://www.w3.org/2000/svg", "text"); xLabel.setAttribute("x", width / 2); xLabel.setAttribute("y", height - 12); xLabel.setAttribute("text-anchor", "middle"); xLabel.setAttribute("class", "axis-label"); xLabel.textContent = state.xColumn; axes.append(xLabel);
  for (let i = 0; i <= xIntervals; i += 1) {
    const tick = document.createElementNS("http://www.w3.org/2000/svg", "text");
    tick.setAttribute("x", x(start + i * span / xIntervals)); tick.setAttribute("y", height - 30);
    tick.setAttribute("text-anchor", "middle"); tick.setAttribute("class", "axis-label");
    tick.textContent = (start + i * span / xIntervals).toPrecision(6); axes.append(tick);
  }
  $("legend").replaceChildren();
  state.yColumns.forEach((name, seriesIndex) => {
    const color = colors[seriesIndex % colors.length];
    let path = "";
    points.forEach((point) => {
      if (point.x < start || point.x > end) return;
      const value = point.ys[seriesIndex];
      if (!Number.isFinite(value)) return;
      path += `${path ? "L" : "M"}${x(point.x).toFixed(2)} ${y(value).toFixed(2)} `;
    });
    const element = document.createElementNS("http://www.w3.org/2000/svg", "path"); element.setAttribute("d", path); element.setAttribute("class", "data-line"); element.setAttribute("stroke", color); lines.append(element);
    const label = document.createElement("span"); label.className = "legend-item";
    const swatch = document.createElement("i"); swatch.className = "legend-swatch"; swatch.style.background = color;
    label.append(swatch, document.createTextNode(name)); $("legend").append(label);
  });
}

function download(text, name, type) { const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([text], { type })); link.download = name; link.click(); URL.revokeObjectURL(link.href); }

function exportText(format) {
  const file = currentFile();
  if (!file || !state.rows.length || !state.yColumns.length) return;
  const indexes = [state.columns.indexOf(state.xColumn), ...state.yColumns.map((name) => state.columns.indexOf(name))];
  const header = [state.xColumn, ...state.yColumns];
  const rows = state.rows.map((row) => indexes.map((index) => row[index] ?? ""));
  const block = state.scanData?.blocks[scanSelect.value];
  const blockNumber = Number(scanSelect.value) + 1;
  const origin = block ? [`# Full scan block ${blockNumber}, SPEC #${block.scan} ${block.type}, ${rows.length} rows`, `# Source SHA-256: ${state.scanData.sourceSha256}`] : ["# Sampled preview rows"];
  const comments = ["# RostLab beamline archive", `# Source: ${file.source}`, `# Year: ${file.year}`, `# Trip: ${file.trip}`, `# File: ${file.relativePath}`, ...origin, `# Columns selected manually: ${header.join(", ")}`, "# Zoom does not change exported rows.", "# Original column units retained; choose the matching energy units on import.", "# No normalization, channel ratio, or background subtraction applied."];
  const body = format === "csv" ? [header.map((name) => /[,"\n]/.test(name) ? `"${name.replaceAll('"', '""')}"` : name).join(","), ...rows.map((row) => row.join(","))].join("\n") : [...comments, `# ${header.join("  ")}`, ...rows.map((row) => row.join("  "))].join("\n");
  const name = block ? `${file.name}.block-${blockNumber}.scan-${block.scan}` : file.name;
  download(body + "\n", `${name}.${format}`, format === "csv" ? "text/csv" : "text/plain");
}

async function start() {
  try {
    const [manifest, previews, catalog] = await Promise.all([
      `beamline-manifest.json?v=${dataVersion}`, `beamline-previews.json?v=${dataVersion}`, "scan-data/index.json?v=20261208-scans"
    ].map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Archive data request failed (HTTP ${response.status}). Please reload the page.`);
      return response.json();
    }));
    state.manifest = manifest; state.previews = previews; state.catalog = catalog;
    for (const field of ["files", "trips", "sources"]) {
      $(`count-${field}`).textContent = manifest.summary[field].toLocaleString();
    }
    updateFilters();
  } catch (error) {
    state.emptyNote = "Could not load the archive. Reload this page to try again.";
    $("status").textContent = `Could not load archive index: ${error.message}`; $("status").classList.add("error");
    renderPlot();
  }
}

[sourceSelect, yearSelect, tripSelect].forEach((select) => select.addEventListener("change", () => {
  state.fileSearch = ""; fileSearchInput.value = ""; updateFilters();
}));
$("previews-only").addEventListener("change", (event) => { state.plottableOnly = event.target.checked; updateFileOptions(); });
fileSelect.addEventListener("change", loadFile);
scanSelect.addEventListener("change", selectScan);
$("retry-file").addEventListener("click", loadFile);
fileSearchInput.addEventListener("input", () => { state.fileSearch = fileSearchInput.value; updateFileOptions(); });
xSelect.addEventListener("change", () => { state.xColumn = xSelect.value; renderPlot(); });
$("zoom-in").addEventListener("click", () => { state.zoom = Math.min(12, state.zoom * 1.35); renderPlot(); });
$("zoom-out").addEventListener("click", () => { state.zoom = Math.max(1, state.zoom / 1.35); renderPlot(); });
$("pan-left").addEventListener("click", () => { state.offset = Math.max(0, state.offset - .12); renderPlot(); });
$("pan-right").addEventListener("click", () => { state.offset = Math.min(1, state.offset + .12); renderPlot(); });
$("reset-view").addEventListener("click", () => { state.zoom = 1; state.offset = 0; renderPlot(); });
$("download-csv").addEventListener("click", () => exportText("csv"));
$("download-dat").addEventListener("click", () => exportText("dat"));
new ResizeObserver(() => { if (state.manifest) renderPlot(); }).observe($("plot"));
if (window.matchMedia("(max-width: 760px)").matches) $("archive-browser").open = false;
start();
