const loginForm = document.querySelector("#admin-login-form");
const adminMessage = document.querySelector("#admin-message");
const hospitalTitle = document.querySelector("#admin-hospital-title");
const hospitalMeta = document.querySelector("#admin-hospital-meta");
const refreshButton = document.querySelector("#refresh-records");
const adminCases = document.querySelector("#admin-cases");
const themeToggle = document.querySelector("#theme-toggle");
const languageSelect = document.querySelector("#language-select");

let loggedInHospitalName = "";
let loggedInPassword = "";
let currentLanguage = localStorage.getItem("gh_language") || "en";
let currentTheme = localStorage.getItem("gh_theme") || "light";

const translations = {
  en: {
    "controls.language": "Language",
    "controls.themeLight": "Dark mode",
    "controls.themeDark": "Light mode",
    "admin.eyebrow": "GoldenHour Admin",
    "admin.title": "Hospital records console",
    "admin.lead": "Only the selected hospital keeps that patient's journey, vitals, and case history.",
    "admin.backToDispatch": "Back to dispatch",
    "login.eyebrow": "Hospital Login",
    "login.title": "Authenticate by hospital name",
    "login.hospitalName": "Hospital name",
    "login.password": "Password",
    "login.hospitalPlaceholder": "Enter exact hospital name",
    "login.openDashboard": "Open hospital dashboard",
    "dashboard.eyebrow": "Hospital Dashboard",
    "dashboard.noHospitalSelected": "No hospital selected",
    "dashboard.loginHelp": "Login to inspect patient records for one hospital only.",
    "dashboard.refresh": "Refresh records",
    "dashboard.empty": "Hospital-specific patient records will appear here after login.",
    "dashboard.noPatients": "No patients stored for this hospital yet.",
    "messages.requestFailed": "Request failed",
    "messages.authenticating": "Authenticating hospital...",
    "messages.loaded": "Hospital dashboard loaded.",
    "messages.refreshing": "Refreshing records...",
    "messages.refreshed": "Records refreshed.",
    "messages.preparingPdf": "Preparing PDF report for {patient}...",
    "messages.pdfDownloaded": "PDF report downloaded.",
    "labels.bloodPressure": "Blood pressure",
    "labels.oxygenLevel": "Oxygen level",
    "labels.heartRate": "Heart rate",
    "labels.pulse": "Pulse",
    "labels.temperature": "Temperature",
    "labels.lowest": "Lowest",
    "labels.highest": "Highest",
    "labels.average": "Average",
    "labels.vitalsSummaryUnavailable": "No vitals summary available yet.",
    "labels.vitalsGraphUnavailable": "No vitals graph available yet.",
    "labels.heartRateLegend": "Heart rate",
    "labels.bpLegend": "Systolic BP",
    "labels.spo2Legend": "SpO2",
    "labels.graphEarlier": "Earlier",
    "labels.graphLatest": "Latest",
    "labels.unknownEmergency": "Unknown emergency",
    "labels.noVitalsSaved": "No vitals saved yet",
    "labels.phone": "Phone",
    "labels.notShared": "Not shared",
    "labels.ambulance": "Ambulance",
    "labels.unknown": "Unknown",
    "labels.pickup": "Pickup",
    "labels.route": "Route",
    "labels.criticalNotes": "Critical notes",
    "labels.noCriticalNotes": "No critical notes",
    "labels.lastVitals": "Last vitals",
    "labels.vitalsSummaryTitle": "Vitals summary during ambulance journey",
    "labels.vitalsTrendTitle": "Vitals trend during ambulance journey",
    "labels.downloadPdf": "Download PDF report"
  },
  hi: {
    "controls.language": "भाषा",
    "controls.themeLight": "डार्क मोड",
    "controls.themeDark": "लाइट मोड",
    "admin.eyebrow": "गोल्डनआवर एडमिन",
    "admin.title": "अस्पताल रिकॉर्ड्स कंसोल",
    "admin.lead": "केवल चुना हुआ अस्पताल ही उस मरीज की यात्रा, वाइटल्स और केस हिस्ट्री रखता है।",
    "admin.backToDispatch": "डिस्पैच पर वापस जाएँ",
    "login.eyebrow": "अस्पताल लॉगिन",
    "login.title": "अस्पताल नाम से प्रमाणित करें",
    "login.hospitalName": "अस्पताल का नाम",
    "login.password": "पासवर्ड",
    "login.hospitalPlaceholder": "सटीक अस्पताल नाम दर्ज करें",
    "login.openDashboard": "अस्पताल डैशबोर्ड खोलें",
    "dashboard.eyebrow": "अस्पताल डैशबोर्ड",
    "dashboard.noHospitalSelected": "कोई अस्पताल चयनित नहीं",
    "dashboard.loginHelp": "केवल एक अस्पताल के मरीज रिकॉर्ड देखने के लिए लॉगिन करें।",
    "dashboard.refresh": "रिकॉर्ड्स रीफ्रेश करें",
    "dashboard.empty": "लॉगिन के बाद अस्पताल-विशिष्ट मरीज रिकॉर्ड यहाँ दिखेंगे।",
    "dashboard.noPatients": "इस अस्पताल के लिए अभी कोई मरीज रिकॉर्ड नहीं है।",
    "messages.requestFailed": "अनुरोध विफल हुआ",
    "messages.authenticating": "अस्पताल प्रमाणित किया जा रहा है...",
    "messages.loaded": "अस्पताल डैशबोर्ड लोड हो गया।",
    "messages.refreshing": "रिकॉर्ड्स रीफ्रेश किए जा रहे हैं...",
    "messages.refreshed": "रिकॉर्ड्स रीफ्रेश हो गए।",
    "messages.preparingPdf": "{patient} के लिए PDF रिपोर्ट तैयार की जा रही है...",
    "messages.pdfDownloaded": "PDF रिपोर्ट डाउनलोड हो गई।",
    "labels.bloodPressure": "रक्तचाप",
    "labels.oxygenLevel": "ऑक्सीजन स्तर",
    "labels.heartRate": "हृदय गति",
    "labels.pulse": "नाड़ी",
    "labels.temperature": "तापमान",
    "labels.lowest": "न्यूनतम",
    "labels.highest": "अधिकतम",
    "labels.average": "औसत",
    "labels.vitalsSummaryUnavailable": "अभी कोई वाइटल्स सारांश उपलब्ध नहीं है।",
    "labels.vitalsGraphUnavailable": "अभी कोई वाइटल्स ग्राफ उपलब्ध नहीं है।",
    "labels.heartRateLegend": "हृदय गति",
    "labels.bpLegend": "सिस्टोलिक BP",
    "labels.spo2Legend": "SpO2",
    "labels.graphEarlier": "पहले",
    "labels.graphLatest": "नवीनतम",
    "labels.unknownEmergency": "अज्ञात आपातकाल",
    "labels.noVitalsSaved": "अभी कोई वाइटल्स सेव नहीं हैं",
    "labels.phone": "फ़ोन",
    "labels.notShared": "साझा नहीं किया गया",
    "labels.ambulance": "एम्बुलेंस",
    "labels.unknown": "अज्ञात",
    "labels.pickup": "पिकअप",
    "labels.route": "रूट",
    "labels.criticalNotes": "महत्वपूर्ण नोट्स",
    "labels.noCriticalNotes": "कोई महत्वपूर्ण नोट्स नहीं",
    "labels.lastVitals": "अंतिम वाइटल्स",
    "labels.vitalsSummaryTitle": "एम्बुलेंस यात्रा के दौरान वाइटल्स सारांश",
    "labels.vitalsTrendTitle": "एम्बुलेंस यात्रा के दौरान वाइटल्स ट्रेंड",
    "labels.downloadPdf": "PDF रिपोर्ट डाउनलोड करें"
  },
  kn: {
    "controls.language": "ಭಾಷೆ",
    "controls.themeLight": "ಡಾರ್ಕ್ ಮೋಡ್",
    "controls.themeDark": "ಲೈಟ್ ಮೋಡ್",
    "admin.eyebrow": "ಗೋಲ್ಡನ್ ಅವರ್ ಆಡ್ಮಿನ್",
    "admin.title": "ಆಸ್ಪತ್ರೆ ದಾಖಲೆಗಳ ಕನ್ಸೋಲ್",
    "admin.lead": "ಆಯ್ಕೆ ಮಾಡಿದ ಆಸ್ಪತ್ರೆಯಲ್ಲೇ ಆ ರೋಗಿಯ ಪ್ರಯಾಣ, ವೈಟಲ್ಸ್ ಮತ್ತು ಪ್ರಕರಣ ಇತಿಹಾಸ ಉಳಿಯುತ್ತದೆ.",
    "admin.backToDispatch": "ಡಿಸ್ಪ್ಯಾಚ್‌ಗೆ ಹಿಂತಿರುಗಿ",
    "login.eyebrow": "ಆಸ್ಪತ್ರೆ ಲಾಗಿನ್",
    "login.title": "ಆಸ್ಪತ್ರೆ ಹೆಸರಿನಿಂದ ದೃಢೀಕರಿಸಿ",
    "login.hospitalName": "ಆಸ್ಪತ್ರೆಯ ಹೆಸರು",
    "login.password": "ಪಾಸ್ವರ್ಡ್",
    "login.hospitalPlaceholder": "ನಿಖರವಾದ ಆಸ್ಪತ್ರೆ ಹೆಸರನ್ನು ನಮೂದಿಸಿ",
    "login.openDashboard": "ಆಸ್ಪತ್ರೆ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ತೆರೆ",
    "dashboard.eyebrow": "ಆಸ್ಪತ್ರೆ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    "dashboard.noHospitalSelected": "ಯಾವ ಆಸ್ಪತ್ರೆಯೂ ಆಯ್ಕೆ ಆಗಿಲ್ಲ",
    "dashboard.loginHelp": "ಒಂದು ಆಸ್ಪತ್ರೆಯ ರೋಗಿ ದಾಖಲೆಗಳನ್ನು ನೋಡಲು ಲಾಗಿನ್ ಮಾಡಿ.",
    "dashboard.refresh": "ದಾಖಲೆಗಳನ್ನು ರಿಫ್ರೆಶ್ ಮಾಡಿ",
    "dashboard.empty": "ಲಾಗಿನ್ ಆದ ನಂತರ ಆಸ್ಪತ್ರೆ-ನಿರ್ದಿಷ್ಟ ರೋಗಿ ದಾಖಲೆಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.",
    "dashboard.noPatients": "ಈ ಆಸ್ಪತ್ರೆಗಾಗಿ ಇನ್ನೂ ಯಾವುದೇ ರೋಗಿ ದಾಖಲೆಗಳಿಲ್ಲ.",
    "messages.requestFailed": "ವಿನಂತಿ ವಿಫಲವಾಗಿದೆ",
    "messages.authenticating": "ಆಸ್ಪತ್ರೆಯನ್ನು ದೃಢೀಕರಿಸಲಾಗುತ್ತಿದೆ...",
    "messages.loaded": "ಆಸ್ಪತ್ರೆ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಲೋಡ್ ಆಯಿತು.",
    "messages.refreshing": "ದಾಖಲೆಗಳನ್ನು ರಿಫ್ರೆಶ್ ಮಾಡಲಾಗುತ್ತಿದೆ...",
    "messages.refreshed": "ದಾಖಲೆಗಳು ರಿಫ್ರೆಶ್ ಆಗಿವೆ.",
    "messages.preparingPdf": "{patient}ಗಾಗಿ PDF ವರದಿ ಸಿದ್ಧವಾಗುತ್ತಿದೆ...",
    "messages.pdfDownloaded": "PDF ವರದಿ ಡೌನ್‌ಲೋಡ್ ಆಯಿತು.",
    "labels.bloodPressure": "ರಕ್ತದೊತ್ತಡ",
    "labels.oxygenLevel": "ಆಮ್ಲಜನಕ ಮಟ್ಟ",
    "labels.heartRate": "ಹೃದಯ ಮಿಡಿತ",
    "labels.pulse": "ನಾಡಿ",
    "labels.temperature": "ತಾಪಮಾನ",
    "labels.lowest": "ಕನಿಷ್ಠ",
    "labels.highest": "ಗರಿಷ್ಠ",
    "labels.average": "ಸರಾಸರಿ",
    "labels.vitalsSummaryUnavailable": "ಇನ್ನೂ ವೈಟಲ್ಸ್ ಸಾರಾಂಶ ಲಭ್ಯವಿಲ್ಲ.",
    "labels.vitalsGraphUnavailable": "ಇನ್ನೂ ವೈಟಲ್ಸ್ ಗ್ರಾಫ್ ಲಭ್ಯವಿಲ್ಲ.",
    "labels.heartRateLegend": "ಹೃದಯ ಮಿಡಿತ",
    "labels.bpLegend": "ಸಿಸ್ಟಾಲಿಕ್ BP",
    "labels.spo2Legend": "SpO2",
    "labels.graphEarlier": "ಹಿಂದಿನದು",
    "labels.graphLatest": "ಇತ್ತೀಚಿನದು",
    "labels.unknownEmergency": "ಅಪರಿಚಿತ ತುರ್ತು ಪರಿಸ್ಥಿತಿ",
    "labels.noVitalsSaved": "ಇನ್ನೂ ವೈಟಲ್ಸ್ ಉಳಿಸಲಾಗಿಲ್ಲ",
    "labels.phone": "ಫೋನ್",
    "labels.notShared": "ಹಂಚಲಾಗಿಲ್ಲ",
    "labels.ambulance": "ಆಂಬುಲೆನ್ಸ್",
    "labels.unknown": "ಅಪರಿಚಿತ",
    "labels.pickup": "ಪಿಕಪ್",
    "labels.route": "ಮಾರ್ಗ",
    "labels.criticalNotes": "ಮುಖ್ಯ ಟಿಪ್ಪಣಿಗಳು",
    "labels.noCriticalNotes": "ಮುಖ್ಯ ಟಿಪ್ಪಣಿಗಳು ಇಲ್ಲ",
    "labels.lastVitals": "ಕೊನೆಯ ವೈಟಲ್ಸ್",
    "labels.vitalsSummaryTitle": "ಆಂಬುಲೆನ್ಸ್ ಪ್ರಯಾಣದ ವೈಟಲ್ಸ್ ಸಾರಾಂಶ",
    "labels.vitalsTrendTitle": "ಆಂಬುಲೆನ್ಸ್ ಪ್ರಯಾಣದ ವೈಟಲ್ಸ್ ಟ್ರೆಂಡ್",
    "labels.downloadPdf": "PDF ವರದಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ"
  }
};

function t(key, replacements = {}) {
  const template = translations[currentLanguage]?.[key] ?? translations.en[key] ?? key;
  return Object.entries(replacements).reduce((message, [token, value]) => message.replaceAll(`{${token}}`, String(value)), template);
}

function applyStaticTranslations() {
  document.documentElement.lang = currentLanguage;
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
    node.placeholder = t(node.dataset.i18nPlaceholder);
  });
  if (!loggedInHospitalName) {
    hospitalTitle.textContent = t("dashboard.noHospitalSelected");
    hospitalMeta.textContent = t("dashboard.loginHelp");
  }
  if (themeToggle) {
    themeToggle.textContent = currentTheme === "dark" ? t("controls.themeDark") : t("controls.themeLight");
  }
}

function setTheme(theme) {
  currentTheme = theme;
  document.body.dataset.theme = theme;
  localStorage.setItem("gh_theme", theme);
  if (themeToggle) {
    themeToggle.textContent = currentTheme === "dark" ? t("controls.themeDark") : t("controls.themeLight");
  }
}

function setLanguage(language) {
  currentLanguage = translations[language] ? language : "en";
  localStorage.setItem("gh_language", currentLanguage);
  if (languageSelect) {
    languageSelect.value = currentLanguage;
  }
  applyStaticTranslations();
}

function escapeMarkup(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(typeof data.detail === "string" ? data.detail : t("messages.requestFailed"));
  }
  return data;
}

async function downloadReport(patientCase) {
  const response = await fetch("/api/admin/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      hospital_name: loggedInHospitalName,
      password: loggedInPassword,
      request_id: patientCase.request_id,
    }),
  });

  if (!response.ok) {
    let message = t("messages.requestFailed");
    try {
      const data = await response.json();
      message = typeof data.detail === "string" ? data.detail : message;
    } catch {
      message = response.statusText || message;
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const filename = `${String(patientCase.patient_name || "patient").trim().replace(/\s+/g, "-")}-${patientCase.request_id}.pdf`;
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function average(values) {
  if (!values.length) {
    return null;
  }
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function formatNumber(value, digits = 1) {
  if (value === null || Number.isNaN(value)) {
    return "-";
  }
  return Number(value).toFixed(digits);
}

function parseBloodPressure(value) {
  const [systolic, diastolic] = String(value || "").split("/").map((part) => Number.parseInt(part, 10));
  if (!Number.isFinite(systolic) || !Number.isFinite(diastolic)) {
    return null;
  }
  return { systolic, diastolic };
}

function summarizeVitals(vitalHistory) {
  if (!vitalHistory.length) {
    return null;
  }

  const heartRates = vitalHistory.map((reading) => reading.heart_rate).filter(Number.isFinite);
  const pulses = vitalHistory.map((reading) => reading.pulse).filter(Number.isFinite);
  const spo2Values = vitalHistory.map((reading) => reading.spo2).filter(Number.isFinite);
  const temperatures = vitalHistory.map((reading) => Number(reading.temperature_c)).filter(Number.isFinite);
  const bloodPressures = vitalHistory.map((reading) => parseBloodPressure(reading.blood_pressure)).filter(Boolean);

  const systolicValues = bloodPressures.map((reading) => reading.systolic);
  const diastolicValues = bloodPressures.map((reading) => reading.diastolic);

  function bpLabel(systolic, diastolic) {
    if (systolic === null || diastolic === null || Number.isNaN(systolic) || Number.isNaN(diastolic)) {
      return "-";
    }
    return `${Math.round(systolic)}/${Math.round(diastolic)}`;
  }

  return {
    heartRate: {
      low: Math.min(...heartRates),
      high: Math.max(...heartRates),
      average: average(heartRates),
      unit: "bpm",
    },
    pulse: {
      low: Math.min(...pulses),
      high: Math.max(...pulses),
      average: average(pulses),
      unit: "bpm",
    },
    spo2: {
      low: Math.min(...spo2Values),
      high: Math.max(...spo2Values),
      average: average(spo2Values),
      unit: "%",
    },
    temperature: {
      low: Math.min(...temperatures),
      high: Math.max(...temperatures),
      average: average(temperatures),
      unit: "C",
    },
    bloodPressure: {
      low: bpLabel(Math.min(...systolicValues), Math.min(...diastolicValues)),
      high: bpLabel(Math.max(...systolicValues), Math.max(...diastolicValues)),
      average: bpLabel(average(systolicValues), average(diastolicValues)),
      unit: "",
    },
  };
}

function renderVitalsSummary(summary) {
  if (!summary) {
    return `<div class="summary-empty">${escapeMarkup(t("labels.vitalsSummaryUnavailable"))}</div>`;
  }

  const items = [
    { label: t("labels.bloodPressure"), values: summary.bloodPressure },
    { label: t("labels.oxygenLevel"), values: summary.spo2 },
    { label: t("labels.heartRate"), values: summary.heartRate },
    { label: t("labels.pulse"), values: summary.pulse },
    { label: t("labels.temperature"), values: summary.temperature },
  ];

  return `
    <div class="summary-grid">
      ${items
        .map(
          (item) => `
            <article class="summary-card">
              <span>${escapeMarkup(item.label)}</span>
              <strong>${escapeMarkup(t("labels.lowest"))}: ${escapeMarkup(item.values.low)}${item.values.unit}</strong>
              <strong>${escapeMarkup(t("labels.highest"))}: ${escapeMarkup(item.values.high)}${item.values.unit}</strong>
              <strong>${escapeMarkup(t("labels.average"))}: ${escapeMarkup(typeof item.values.average === "string" ? item.values.average : formatNumber(item.values.average, item.label === t("labels.temperature") ? 1 : 0))}${item.values.unit}</strong>
            </article>
          `,
        )
        .join("")}
    </div>
  `;
}

function buildSeriesPath(series, toY, width, height, padding) {
  if (series.length < 2) {
    return "";
  }

  const stepX = (width - padding * 2) / Math.max(series.length - 1, 1);
  return series
    .map((value, index) => {
      const x = padding + index * stepX;
      const y = toY(value);
      return `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

function renderVitalsGraph(vitalHistory) {
  if (!vitalHistory.length) {
    return `<div class="graph-empty">${escapeMarkup(t("labels.vitalsGraphUnavailable"))}</div>`;
  }

  const heartRates = vitalHistory.map((reading) => Number(reading.heart_rate)).filter(Number.isFinite);
  const spo2Values = vitalHistory.map((reading) => Number(reading.spo2)).filter(Number.isFinite);
  const systolicValues = vitalHistory
    .map((reading) => parseBloodPressure(reading.blood_pressure))
    .filter(Boolean)
    .map((reading) => reading.systolic);

  const width = 760;
  const height = 240;
  const padding = 34;
  const allValues = [...heartRates, ...spo2Values, ...systolicValues];
  const minValue = Math.min(...allValues, 70);
  const maxValue = Math.max(...allValues, 180);
  const range = Math.max(maxValue - minValue, 20);

  function toY(value) {
    return height - padding - ((value - minValue) / range) * (height - padding * 2);
  }

  const heartPath = buildSeriesPath(heartRates, toY, width, height, padding);
  const spo2Path = buildSeriesPath(spo2Values, toY, width, height, padding);
  const systolicPath = buildSeriesPath(systolicValues, toY, width, height, padding);
  const ticks = [0, 0.25, 0.5, 0.75, 1];

  return `
    <div class="graph-wrap">
      <div class="graph-legend" aria-label="Vitals graph legend">
        <span class="legend-item"><i class="legend-swatch legend-heart"></i>${escapeMarkup(t("labels.heartRateLegend"))}</span>
        <span class="legend-item"><i class="legend-swatch legend-bp"></i>${escapeMarkup(t("labels.bpLegend"))}</span>
        <span class="legend-item"><i class="legend-swatch legend-spo2"></i>${escapeMarkup(t("labels.spo2Legend"))}</span>
      </div>
      <svg class="vitals-graph" viewBox="0 0 ${width} ${height}" role="img" aria-label="Vitals trend graph">
        <rect x="0" y="0" width="${width}" height="${height}" rx="18" fill="#f7faf8"></rect>
        ${ticks
          .map((tick) => {
            const value = minValue + range * tick;
            const y = toY(value);
            return `
              <line x1="${padding}" y1="${y.toFixed(1)}" x2="${width - padding}" y2="${y.toFixed(1)}" stroke="#d7dfda" stroke-width="1"></line>
              <text x="10" y="${(y + 4).toFixed(1)}" fill="#6a7670" font-size="11" font-weight="700">${Math.round(value)}</text>
            `;
          })
          .join("")}
        <line x1="${padding}" y1="${height - padding}" x2="${width - padding}" y2="${height - padding}" stroke="#a9b5ae" stroke-width="1.2"></line>
        <line x1="${padding}" y1="${padding}" x2="${padding}" y2="${height - padding}" stroke="#a9b5ae" stroke-width="1.2"></line>
        <text x="${padding}" y="${height - 10}" fill="#6a7670" font-size="11" font-weight="700">${escapeMarkup(t("labels.graphEarlier"))}</text>
        <text x="${width - padding - 28}" y="${height - 10}" fill="#6a7670" font-size="11" font-weight="700">${escapeMarkup(t("labels.graphLatest"))}</text>
        ${heartPath ? `<path d="${heartPath}" fill="none" stroke="#c33131" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"></path>` : ""}
        ${systolicPath ? `<path d="${systolicPath}" fill="none" stroke="#315d9a" stroke-width="3" stroke-dasharray="10 7" stroke-linecap="round" stroke-linejoin="round"></path>` : ""}
        ${spo2Path ? `<path d="${spo2Path}" fill="none" stroke="#0e6f67" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"></path>` : ""}
      </svg>
    </div>
  `;
}

function renderCases(data) {
  hospitalTitle.textContent = data.hospital.name;
  hospitalMeta.textContent = `${data.hospital.address || "Address unavailable"}${data.hospital.phone ? ` | ${data.hospital.phone}` : ""}`;
  adminCases.replaceChildren();

  if (!data.cases.length) {
    const empty = document.createElement("article");
    empty.className = "case-empty";
    empty.textContent = t("dashboard.noPatients");
    adminCases.append(empty);
    return;
  }

  data.cases.forEach((patientCase) => {
    const lastVitals = patientCase.last_vitals
      ? `HR ${patientCase.last_vitals.heart_rate} bpm | BP ${patientCase.last_vitals.blood_pressure} | SpO2 ${patientCase.last_vitals.spo2}% | Temp ${patientCase.last_vitals.temperature_c}C`
      : t("labels.noVitalsSaved");
    const vitalHistory = patientCase.vital_history || [];
    const vitalsSummaryMarkup = renderVitalsSummary(summarizeVitals(vitalHistory));
    const vitalsGraphMarkup = renderVitalsGraph(vitalHistory);

    const card = document.createElement("article");
    card.className = "patient-card";
    card.innerHTML = `
      <div class="patient-topline">
        <div>
          <h3>${escapeMarkup(patientCase.patient_name)}</h3>
          <p>${escapeMarkup(patientCase.emergency_type || t("labels.unknownEmergency"))}</p>
        </div>
        <div class="patient-actions">
          <strong>${escapeMarkup(patientCase.status)}</strong>
          <button type="button" class="secondary report-button">${escapeMarkup(t("labels.downloadPdf"))}</button>
        </div>
      </div>
      <div class="patient-grid">
        <div><span>${escapeMarkup(t("labels.phone"))}</span><strong>${escapeMarkup(patientCase.contact_phone || t("labels.notShared"))}</strong></div>
        <div><span>${escapeMarkup(t("labels.ambulance"))}</span><strong>${escapeMarkup(patientCase.ambulance_unit || t("labels.unknown"))}</strong></div>
        <div><span>${escapeMarkup(t("labels.pickup"))}</span><strong>${escapeMarkup(patientCase.pickup_address || t("labels.unknown"))}</strong></div>
        <div><span>${escapeMarkup(t("labels.route"))}</span><strong>${escapeMarkup(patientCase.route_distance_km || "-")} km | ETA ${escapeMarkup(patientCase.eta_minutes || "-")} min</strong></div>
        <div><span>${escapeMarkup(t("labels.criticalNotes"))}</span><strong>${escapeMarkup(patientCase.critical_notes || t("labels.noCriticalNotes"))}</strong></div>
        <div><span>${escapeMarkup(t("labels.lastVitals"))}</span><strong>${escapeMarkup(lastVitals)}</strong></div>
      </div>
      <div class="timeline">
        <h4>${escapeMarkup(t("labels.vitalsSummaryTitle"))}</h4>
        ${vitalsSummaryMarkup}
        <div class="graph-section">
          <h4>${escapeMarkup(t("labels.vitalsTrendTitle"))}</h4>
          ${vitalsGraphMarkup}
        </div>
      </div>
    `;
    const reportButton = card.querySelector(".report-button");
    reportButton.addEventListener("click", async () => {
      reportButton.disabled = true;
      adminMessage.textContent = t("messages.preparingPdf", { patient: patientCase.patient_name });
      try {
        await downloadReport(patientCase);
        adminMessage.textContent = t("messages.pdfDownloaded");
      } catch (error) {
        adminMessage.textContent = error.message;
      } finally {
        reportButton.disabled = false;
      }
    });
    adminCases.append(card);
  });
}

async function loadHospitalRecords() {
  const data = await fetchJson("/api/admin/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ hospital_name: loggedInHospitalName, password: loggedInPassword }),
  });
  renderCases(data);
  refreshButton.disabled = false;
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const formData = new FormData(loginForm);
  loggedInHospitalName = String(formData.get("hospital_name") || "").trim();
  loggedInPassword = String(formData.get("password") || "").trim();

  adminMessage.textContent = t("messages.authenticating");
  try {
    await loadHospitalRecords();
    adminMessage.textContent = t("messages.loaded");
  } catch (error) {
    adminMessage.textContent = error.message;
    refreshButton.disabled = true;
  }
});

refreshButton.addEventListener("click", async () => {
  if (!loggedInHospitalName || !loggedInPassword) {
    return;
  }
  adminMessage.textContent = t("messages.refreshing");
  try {
    await loadHospitalRecords();
    adminMessage.textContent = t("messages.refreshed");
  } catch (error) {
    adminMessage.textContent = error.message;
  }
});

if (languageSelect) {
  languageSelect.value = currentLanguage;
  languageSelect.addEventListener("change", (event) => setLanguage(event.target.value));
}
if (themeToggle) {
  themeToggle.addEventListener("click", () => setTheme(currentTheme === "dark" ? "light" : "dark"));
}

setTheme(currentTheme);
applyStaticTranslations();
