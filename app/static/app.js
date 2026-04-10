const form = document.querySelector("#sos-form");
const formMessage = document.querySelector("#form-message");
const locationStatus = document.querySelector("#location-status");
const submitButton = document.querySelector("#submit-button");
const locateButton = document.querySelector("#locate-button");
const themeToggle = document.querySelector("#theme-toggle");
const languageSelect = document.querySelector("#language-select");
const emergencyType = document.querySelector("#emergency-type");
const hospitalList = document.querySelector("#hospital-list");
const hospitalCount = document.querySelector("#hospital-count");
const eventLog = document.querySelector("#event-log");
const driverRoute = document.querySelector("#driver-route");
const controlCorridor = document.querySelector("#control-corridor");
const trafficControls = document.querySelector("#traffic-controls");
const chart = document.querySelector("#heart-chart");
const chartContext = chart.getContext("2d");
const requestStage = document.querySelector("#request-stage");
const surveillanceStage = document.querySelector("#surveillance-stage");

let activeSocket;
let activeEtaTimer;
let activeCountdownTimer;
let heartSeries = [];
let spo2Series = [];
let bloodPressureSeries = [];
let currentLocation;
let selectedHospital;
let activeCase;
let latestVitals;
let map;
let surveillanceMap;
let userMarker;
let hospitalMarkers = [];
let routeLine;
let ambulanceMarker;
let pickupMarker;
let destinationMarker;
let controlMarkers = [];
let routeCoordinates = [];
let activeTransportTimer;
let transportStartedAt;
let transportDurationSeconds = 0;
let transportDistanceKm = 0;
let transportAverageSpeedKmh = 0;
let etaRefreshMs = 20000;
let arrivalCountdownSeconds = 60;
let lastTrafficAlertSignature = "";
let currentLanguage = localStorage.getItem("gh_language") || "en";
let currentTheme = localStorage.getItem("gh_theme") || "light";

const translations = {
  en: {
    "nav.dispatch": "Dispatch",
    "nav.admin": "Hospital Admin",
    "controls.language": "Language",
    "controls.themeLight": "Dark mode",
    "controls.themeDark": "Light mode",
    "hero.title": "Emergency Ambulance Request",
    "hero.description": "Share the patient location, review nearby hospitals, and dispatch with route visibility and hospital intake readiness.",
    "hero.chipOperational": "Operational Mode",
    "hero.chipDistance": "Distance Synced",
    "hero.chipHospital": "Hospital Ready",
    "sos.eyebrow": "SOS",
    "sos.title": "Enter emergency details",
    "actions.useCurrentLocation": "Use Current Location",
    "actions.dispatchAmbulance": "Dispatch Ambulance",
    "fields.patientName": "Patient name",
    "fields.contactPhone": "Contact phone",
    "fields.emergencyType": "Emergency type",
    "fields.criticalNotes": "Critical notes",
    "placeholders.patientName": "Unknown patient",
    "placeholders.emergencyType": "e.g. Heart attack, trauma, respiratory distress",
    "placeholders.criticalNotes": "Blood group, allergies, visible symptoms, medication",
    "hospital.nearest": "Nearest hospitals",
    "surveillance.eyebrow": "Surveillance mode",
    "workflow.request": "Request",
    "workflow.dispatch": "Dispatch",
    "workflow.routeClearance": "Route clearance",
    "workflow.monitor": "Monitor",
    "metrics.requestId": "Request ID",
    "metrics.ambulanceUnit": "Ambulance unit",
    "metrics.traffic": "Traffic",
    "metrics.averageSpeed": "Average speed",
    "metrics.routeEta": "Route ETA",
    "metrics.distance": "Distance",
    "metrics.remaining": "Remaining",
    "metrics.arrivalSim": "Arrival sim",
    "metrics.trafficAlert": "Traffic alert",
    "journey.title": "Journey progress",
    "route.title": "Ambulance route",
    "intake.title": "Hospital intake dashboard",
    "intake.receivingHospital": "Receiving hospital",
    "intake.emergency": "Emergency",
    "intake.authorityCall": "Authority call",
    "intake.criticalNotes": "Critical notes",
    "vitals.status": "Status",
    "vitals.heartRate": "Heart rate",
    "vitals.bloodPressure": "Blood pressure",
    "vitals.pulse": "Pulse",
    "vitals.spo2": "SpO2",
    "vitals.temperature": "Temperature",
    "chart.title": "Patient vitals trend graph",
    "chart.heartRate": "Heart rate",
    "chart.bloodPressure": "Blood pressure",
    "chart.oxygenLevel": "Oxygen level",
    "log.title": "Event log",
    "status.locationNotShared": "Location not shared yet.",
    "status.fetchingLocation": "Fetching current location...",
    "status.locationLocked": "Location locked within {accuracy} m.",
    "status.shareLocationFirst": "Share current location first.",
    "status.selectHospitalFirst": "Select a nearby hospital first.",
    "status.searching": "Searching...",
    "status.waitingForLocation": "Waiting for location",
    "status.noHospitalsFound": "No hospitals found",
    "status.checkingRouteEta": "Checking route ETA...",
    "status.selectedHospital": "{hospital} selected.",
    "status.creatingEmergencyRequest": "Creating emergency request...",
    "status.ambulanceDispatched": "Ambulance dispatched.",
    "status.geolocationUnsupported": "Geolocation is not supported in this browser.",
    "status.requestFailed": "Request failed",
    "status.waitingForPatientLoading": "Waiting for patient loading",
    "status.enRoute": "En route",
    "status.awaitingSos": "Awaiting SOS",
    "status.vitalsBeginAfterPickup": "Vitals begin after the ambulance reaches pickup and the patient is loaded.",
    "status.waitingForRouteLock": "Waiting for route lock",
    "status.liveRouteFromOsrm": "Live route from OSRM",
    "status.waitingForDispatch": "Waiting for dispatch",
    "status.ambulanceEnRoute": "Ambulance en route",
    "status.receivingLiveVitals": "Receiving live vitals",
    "status.patientArrived": "Patient arrived",
    "status.caseSubtitleDispatched": "Ambulance dispatched. Patient monitoring starts after pickup.",
    "status.caseSubtitleLoaded": "Patient loaded. Live vitals streaming to hospital intake.",
    "status.caseSubtitleArrived": "Patient reached hospital. Intake monitoring remains active.",
    "status.trafficProfileReady": "{traffic} across the actual hospital route",
    "status.routeGenerated": "Priority corridor route generated live",
    "status.noMappedTrafficSignals": "Route live. No mapped traffic signals found.",
    "status.pendingControlPoints": "{count} control points pending",
    "status.greenCorridorCleared": "Green corridor cleared",
    "status.routeInstructionsUnavailable": "Route instructions unavailable from routing provider.",
    "status.useRouteMapToCoordinate": "Use route map to coordinate corridor clearance.",
    "status.arrived": "Arrived",
    "status.ambulanceReachedHospital": "Ambulance reached hospital",
    "status.kmLeftTraffic": "{km} km left under {traffic}",
    "status.distanceUnavailable": "Distance unavailable",
    "status.byRoadWithEta": "{distance} km by road • {eta} min",
    "status.byRoad": "{distance} km by road",
    "status.unknown": "unknown",
    "status.notConfigured": "Not configured",
    "status.trafficSignal": "Traffic signal",
    "status.noMappedTrafficSignalsList": "No mapped traffic signals found near this route.",
    "status.driverInstruction": "{instruction} for {distance} km",
    "status.clearRoadBeforeSegment": "Clear {road} before ambulance reaches segment {segment}",
    "status.clearSignalBeforeCheckpoint": "Clear {label} before checkpoint {checkpoint}",
    "status.clearedSignal": "Cleared {label}",
    "log.location": "Location",
    "log.pickupCoordinatesReceived": "Pickup coordinates received",
    "log.monitor": "Monitor",
    "log.liveVitalsConnected": "Live vitals connected",
    "log.liveVitalsStopped": "Live vitals stopped",
    "log.corridorCleared": "Corridor cleared",
    "log.routeMap": "Route map",
    "log.etaRefreshed": "ETA refreshed",
    "log.eta": "ETA",
    "log.hospital": "Hospital",
    "log.patient": "Patient",
    "log.sosCreated": "SOS created",
    "log.ambulance": "Ambulance",
    "log.traffic": "Traffic",
    "log.trafficAlert": "Traffic alert",
    "log.trafficAlertReason": "Traffic alert reason",
    "log.authority": "Authority",
    "log.arrivalCountdown": "Arrival countdown",
    "log.arrivedAtPickup": "Arrived at pickup",
    "log.loadedIntoAmbulance": "Loaded into ambulance",
    "log.patientReachedDestination": "Patient reached destination"
  },
  hi: {
    "nav.dispatch": "डिस्पैच",
    "nav.admin": "अस्पताल एडमिन",
    "controls.language": "भाषा",
    "controls.themeLight": "डार्क मोड",
    "controls.themeDark": "लाइट मोड",
    "hero.title": "आपातकालीन एम्बुलेंस अनुरोध",
    "hero.description": "रोगी का स्थान साझा करें, नज़दीकी अस्पताल देखें और रूट दृश्यता तथा अस्पताल तैयारी के साथ डिस्पैच करें।",
    "hero.chipOperational": "ऑपरेशनल मोड",
    "hero.chipDistance": "दूरी सिंक",
    "hero.chipHospital": "अस्पताल तैयार",
    "sos.eyebrow": "एसओएस",
    "sos.title": "आपातकालीन विवरण दर्ज करें",
    "actions.useCurrentLocation": "वर्तमान स्थान उपयोग करें",
    "actions.dispatchAmbulance": "एम्बुलेंस भेजें",
    "fields.patientName": "रोगी का नाम",
    "fields.contactPhone": "संपर्क फ़ोन",
    "fields.emergencyType": "आपातकाल का प्रकार",
    "fields.criticalNotes": "महत्वपूर्ण नोट्स",
    "placeholders.patientName": "अज्ञात रोगी",
    "placeholders.emergencyType": "जैसे हार्ट अटैक, ट्रॉमा, श्वसन कष्ट",
    "placeholders.criticalNotes": "ब्लड ग्रुप, एलर्जी, लक्षण, दवा",
    "hospital.nearest": "नज़दीकी अस्पताल",
    "surveillance.eyebrow": "निगरानी मोड",
    "workflow.request": "अनुरोध",
    "workflow.dispatch": "डिस्पैच",
    "workflow.routeClearance": "रूट क्लीयरेंस",
    "workflow.monitor": "मॉनिटर",
    "metrics.requestId": "अनुरोध आईडी",
    "metrics.ambulanceUnit": "एम्बुलेंस यूनिट",
    "metrics.traffic": "ट्रैफिक",
    "metrics.averageSpeed": "औसत गति",
    "metrics.routeEta": "रूट ईटीए",
    "metrics.distance": "दूरी",
    "metrics.remaining": "शेष",
    "metrics.arrivalSim": "आगमन सिम",
    "metrics.trafficAlert": "ट्रैफिक अलर्ट",
    "journey.title": "यात्रा प्रगति",
    "route.title": "एम्बुलेंस रूट",
    "intake.title": "अस्पताल इंटेक डैशबोर्ड",
    "intake.receivingHospital": "प्राप्त करने वाला अस्पताल",
    "intake.emergency": "आपातकाल",
    "intake.authorityCall": "अथॉरिटी कॉल",
    "intake.criticalNotes": "महत्वपूर्ण नोट्स",
    "vitals.status": "स्थिति",
    "vitals.heartRate": "हृदय गति",
    "vitals.bloodPressure": "रक्तचाप",
    "vitals.pulse": "नाड़ी",
    "vitals.spo2": "SpO2",
    "vitals.temperature": "तापमान",
    "chart.title": "रोगी वाइटल्स ट्रेंड ग्राफ",
    "chart.heartRate": "हृदय गति",
    "chart.bloodPressure": "रक्तचाप",
    "chart.oxygenLevel": "ऑक्सीजन स्तर",
    "log.title": "इवेंट लॉग",
    "status.locationNotShared": "स्थान अभी साझा नहीं किया गया है।",
    "status.fetchingLocation": "वर्तमान स्थान लिया जा रहा है...",
    "status.locationLocked": "स्थान {accuracy} मीटर के भीतर लॉक हुआ।",
    "status.shareLocationFirst": "पहले वर्तमान स्थान साझा करें।",
    "status.selectHospitalFirst": "पहले नज़दीकी अस्पताल चुनें।",
    "status.searching": "खोजा जा रहा है...",
    "status.waitingForLocation": "स्थान की प्रतीक्षा",
    "status.noHospitalsFound": "कोई अस्पताल नहीं मिला",
    "status.checkingRouteEta": "रूट ईटीए जाँचा जा रहा है...",
    "status.selectedHospital": "{hospital} चुना गया।",
    "status.creatingEmergencyRequest": "आपातकालीन अनुरोध बनाया जा रहा है...",
    "status.ambulanceDispatched": "एम्बुलेंस भेज दी गई।",
    "status.geolocationUnsupported": "इस ब्राउज़र में जियोलोकेशन समर्थित नहीं है।",
    "status.requestFailed": "अनुरोध विफल हुआ",
    "status.waitingForPatientLoading": "रोगी को लोड करने की प्रतीक्षा",
    "status.enRoute": "रास्ते में",
    "status.awaitingSos": "एसओएस की प्रतीक्षा",
    "status.vitalsBeginAfterPickup": "एम्बुलेंस पिकअप तक पहुँचने और रोगी को लोड करने के बाद वाइटल्स शुरू होंगे।",
    "status.waitingForRouteLock": "रूट लॉक की प्रतीक्षा",
    "status.liveRouteFromOsrm": "OSRM से लाइव रूट",
    "status.waitingForDispatch": "डिस्पैच की प्रतीक्षा",
    "status.ambulanceEnRoute": "एम्बुलेंस रास्ते में है",
    "status.receivingLiveVitals": "लाइव वाइटल्स प्राप्त हो रहे हैं",
    "status.patientArrived": "रोगी पहुँच गया",
    "status.caseSubtitleDispatched": "एम्बुलेंस भेज दी गई। रोगी मॉनिटरिंग पिकअप के बाद शुरू होगी।",
    "status.caseSubtitleLoaded": "रोगी लोड हो गया। लाइव वाइटल्स अस्पताल इंटेक तक स्ट्रीम हो रहे हैं।",
    "status.caseSubtitleArrived": "रोगी अस्पताल पहुँच गया। इंटेक मॉनिटरिंग जारी है।",
    "status.trafficProfileReady": "{traffic} वास्तविक अस्पताल रूट पर",
    "status.routeGenerated": "प्राथमिकता कॉरिडोर रूट लाइव बनाया गया",
    "status.noMappedTrafficSignals": "रूट लाइव है। इस मार्ग पर कोई मैप किए गए सिग्नल नहीं मिले।",
    "status.pendingControlPoints": "{count} कंट्रोल पॉइंट शेष",
    "status.greenCorridorCleared": "ग्रीन कॉरिडोर साफ़",
    "status.routeInstructionsUnavailable": "रूट निर्देश उपलब्ध नहीं हैं।",
    "status.useRouteMapToCoordinate": "कॉरिडोर क्लीयरेंस के लिए रूट मैप का उपयोग करें।",
    "status.arrived": "पहुँच गया",
    "status.ambulanceReachedHospital": "एम्बुलेंस अस्पताल पहुँच गई",
    "status.kmLeftTraffic": "{km} किमी शेष, {traffic}",
    "status.distanceUnavailable": "दूरी उपलब्ध नहीं",
    "status.byRoadWithEta": "{distance} किमी सड़क मार्ग • {eta} मिनट",
    "status.byRoad": "{distance} किमी सड़क मार्ग",
    "status.unknown": "अज्ञात",
    "status.notConfigured": "कॉन्फ़िगर नहीं",
    "status.trafficSignal": "ट्रैफिक सिग्नल",
    "status.noMappedTrafficSignalsList": "इस रूट के पास कोई मैप किया गया ट्रैफिक सिग्नल नहीं मिला।",
    "status.driverInstruction": "{instruction} {distance} किमी तक",
    "status.clearRoadBeforeSegment": "सेगमेंट {segment} से पहले {road} साफ़ करें",
    "status.clearSignalBeforeCheckpoint": "चेकपॉइंट {checkpoint} से पहले {label} साफ़ करें",
    "status.clearedSignal": "{label} साफ़ किया गया",
    "log.location": "स्थान",
    "log.pickupCoordinatesReceived": "पिकअप निर्देशांक प्राप्त हुए",
    "log.monitor": "मॉनिटर",
    "log.liveVitalsConnected": "लाइव वाइटल्स कनेक्ट हुए",
    "log.liveVitalsStopped": "लाइव वाइटल्स बंद हुए",
    "log.corridorCleared": "कॉरिडोर साफ़",
    "log.routeMap": "रूट मैप",
    "log.etaRefreshed": "ईटीए रीफ्रेश",
    "log.eta": "ईटीए",
    "log.hospital": "अस्पताल",
    "log.patient": "रोगी",
    "log.sosCreated": "एसओएस बनाया गया",
    "log.ambulance": "एम्बुलेंस",
    "log.traffic": "ट्रैफिक",
    "log.trafficAlert": "ट्रैफिक अलर्ट",
    "log.trafficAlertReason": "ट्रैफिक अलर्ट कारण",
    "log.authority": "अथॉरिटी",
    "log.arrivalCountdown": "आगमन काउंटडाउन",
    "log.arrivedAtPickup": "पिकअप पर पहुँची",
    "log.loadedIntoAmbulance": "एम्बुलेंस में लोड किया गया",
    "log.patientReachedDestination": "रोगी गंतव्य पर पहुँचा"
  },
  kn: {
    "nav.dispatch": "ಡಿಸ್ಪ್ಯಾಚ್",
    "nav.admin": "ಆಸ್ಪತ್ರೆ ಆಡ್ಮಿನ್",
    "controls.language": "ಭಾಷೆ",
    "controls.themeLight": "ಡಾರ್ಕ್ ಮೋಡ್",
    "controls.themeDark": "ಲೈಟ್ ಮೋಡ್",
    "hero.title": "ತುರ್ತು ಆಂಬುಲೆನ್ಸ್ ವಿನಂತಿ",
    "hero.description": "ರೋಗಿಯ ಸ್ಥಳವನ್ನು ಹಂಚಿ, ಸಮೀಪದ ಆಸ್ಪತ್ರೆಗಳನ್ನು ನೋಡಿ ಮತ್ತು ಮಾರ್ಗದ ದೃಶ್ಯತೆ ಹಾಗೂ ಆಸ್ಪತ್ರೆ ಸಿದ್ಧತೆಯೊಂದಿಗೆ ಡಿಸ್ಪ್ಯಾಚ್ ಮಾಡಿ.",
    "hero.chipOperational": "ಆಪರೇಷನಲ್ ಮೋಡ್",
    "hero.chipDistance": "ದೂರ ಸಿಂಕ್",
    "hero.chipHospital": "ಆಸ್ಪತ್ರೆ ಸಿದ್ಧ",
    "sos.eyebrow": "ಎಸ್‌ಒಎಸ್",
    "sos.title": "ತುರ್ತು ವಿವರಗಳನ್ನು ನಮೂದಿಸಿ",
    "actions.useCurrentLocation": "ಪ್ರಸ್ತುತ ಸ್ಥಳ ಬಳಸಿ",
    "actions.dispatchAmbulance": "ಆಂಬುಲೆನ್ಸ್ ಕಳುಹಿಸಿ",
    "fields.patientName": "ರೋಗಿಯ ಹೆಸರು",
    "fields.contactPhone": "ಸಂಪರ್ಕ ಫೋನ್",
    "fields.emergencyType": "ತುರ್ತು ಪರಿಸ್ಥಿತಿ ಪ್ರಕಾರ",
    "fields.criticalNotes": "ಮುಖ್ಯ ಟಿಪ್ಪಣಿಗಳು",
    "placeholders.patientName": "ಅಪರಿಚಿತ ರೋಗಿ",
    "placeholders.emergencyType": "ಉದಾ. ಹೃದಯಾಘಾತ, ಟ್ರಾಮಾ, ಉಸಿರಾಟ ತೊಂದರೆ",
    "placeholders.criticalNotes": "ರಕ್ತ ಗುಂಪು, ಅಲರ್ಜಿಗಳು, ಲಕ್ಷಣಗಳು, ಔಷಧಿ",
    "hospital.nearest": "ಸಮೀಪದ ಆಸ್ಪತ್ರೆಗಳು",
    "surveillance.eyebrow": "ನಿಗಾವಳಿ ಮೋಡ್",
    "workflow.request": "ವಿನಂತಿ",
    "workflow.dispatch": "ಡಿಸ್ಪ್ಯಾಚ್",
    "workflow.routeClearance": "ಮಾರ್ಗ ಕ್ಲಿಯರೆನ್ಸ್",
    "workflow.monitor": "ಮಾನ್ಿಟರ್",
    "metrics.requestId": "ವಿನಂತಿ ಐಡಿ",
    "metrics.ambulanceUnit": "ಆಂಬುಲೆನ್ಸ್ ಯುನಿಟ್",
    "metrics.traffic": "ಟ್ರಾಫಿಕ್",
    "metrics.averageSpeed": "ಸರಾಸರಿ ವೇಗ",
    "metrics.routeEta": "ಮಾರ್ಗ ETA",
    "metrics.distance": "ದೂರ",
    "metrics.remaining": "ಉಳಿದದ್ದು",
    "metrics.arrivalSim": "ಆಗಮನ ಸಿಮ್",
    "metrics.trafficAlert": "ಟ್ರಾಫಿಕ್ ಅಲರ್ಟ್",
    "journey.title": "ಪ್ರಯಾಣ ಪ್ರಗತಿ",
    "route.title": "ಆಂಬುಲೆನ್ಸ್ ಮಾರ್ಗ",
    "intake.title": "ಆಸ್ಪತ್ರೆ ಇಂಟೇಕ್ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್",
    "intake.receivingHospital": "ಸ್ವೀಕರಿಸುವ ಆಸ್ಪತ್ರೆ",
    "intake.emergency": "ತುರ್ತು ಪರಿಸ್ಥಿತಿ",
    "intake.authorityCall": "ಅಧಿಕಾರಿ ಕರೆ",
    "intake.criticalNotes": "ಮುಖ್ಯ ಟಿಪ್ಪಣಿಗಳು",
    "vitals.status": "ಸ್ಥಿತಿ",
    "vitals.heartRate": "ಹೃದಯ ಮಿಡಿತ",
    "vitals.bloodPressure": "ರಕ್ತದೊತ್ತಡ",
    "vitals.pulse": "ನಾಡಿ",
    "vitals.spo2": "SpO2",
    "vitals.temperature": "ತಾಪಮಾನ",
    "chart.title": "ರೋಗಿಯ ವೈಟಲ್ಸ್ ಟ್ರೆಂಡ್ ಗ್ರಾಫ್",
    "chart.heartRate": "ಹೃದಯ ಮಿಡಿತ",
    "chart.bloodPressure": "ರಕ್ತದೊತ್ತಡ",
    "chart.oxygenLevel": "ಆಮ್ಲಜನಕ ಮಟ್ಟ",
    "log.title": "ಈವೆಂಟ್ ಲಾಗ್",
    "status.locationNotShared": "ಸ್ಥಳ ಇನ್ನೂ ಹಂಚಲಾಗಿಲ್ಲ.",
    "status.fetchingLocation": "ಪ್ರಸ್ತುತ ಸ್ಥಳವನ್ನು ಪಡೆಯಲಾಗುತ್ತಿದೆ...",
    "status.locationLocked": "ಸ್ಥಳ {accuracy} ಮೀಟರ್ ಒಳಗೆ ಲಾಕ್ ಆಗಿದೆ.",
    "status.shareLocationFirst": "ಮೊದಲು ಪ್ರಸ್ತುತ ಸ್ಥಳ ಹಂಚಿ.",
    "status.selectHospitalFirst": "ಮೊದಲು ಸಮೀಪದ ಆಸ್ಪತ್ರೆ ಆಯ್ಕೆಮಾಡಿ.",
    "status.searching": "ಹುಡುಕಲಾಗುತ್ತಿದೆ...",
    "status.waitingForLocation": "ಸ್ಥಳಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ",
    "status.noHospitalsFound": "ಯಾವುದೇ ಆಸ್ಪತ್ರೆ ಸಿಗಲಿಲ್ಲ",
    "status.checkingRouteEta": "ಮಾರ್ಗ ETA ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ...",
    "status.selectedHospital": "{hospital} ಆಯ್ಕೆಮಾಡಲಾಗಿದೆ.",
    "status.creatingEmergencyRequest": "ತುರ್ತು ವಿನಂತಿಯನ್ನು ಸೃಷ್ಟಿಸಲಾಗುತ್ತಿದೆ...",
    "status.ambulanceDispatched": "ಆಂಬುಲೆನ್ಸ್ ಕಳುಹಿಸಲಾಗಿದೆ.",
    "status.geolocationUnsupported": "ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಜಿಯೊಲೊಕೇಶನ್ ಬೆಂಬಲಿತವಾಗಿಲ್ಲ.",
    "status.requestFailed": "ವಿನಂತಿ ವಿಫಲವಾಗಿದೆ",
    "status.waitingForPatientLoading": "ರೋಗಿಯನ್ನು ಲೋಡ್ ಮಾಡುವುದಕ್ಕಾಗಿ ಕಾಯುತ್ತಿದೆ",
    "status.enRoute": "ಮಾರ್ಗದಲ್ಲಿದೆ",
    "status.awaitingSos": "ಎಸ್‌ಒಎಸ್‌ಗಾಗಿ ಕಾಯುತ್ತಿದೆ",
    "status.vitalsBeginAfterPickup": "ಆಂಬುಲೆನ್ಸ್ ಪಿಕಪ್ ತಲುಪಿ ರೋಗಿಯನ್ನು ಲೋಡ್ ಮಾಡಿದ ನಂತರ ವೈಟಲ್ಸ್ ಆರಂಭವಾಗುತ್ತದೆ.",
    "status.waitingForRouteLock": "ಮಾರ್ಗ ಲಾಕ್‌ಗಾಗಿ ಕಾಯುತ್ತಿದೆ",
    "status.liveRouteFromOsrm": "OSRM ನಿಂದ ಲೈವ್ ಮಾರ್ಗ",
    "status.waitingForDispatch": "ಡಿಸ್ಪ್ಯಾಚ್‌ಗಾಗಿ ಕಾಯುತ್ತಿದೆ",
    "status.ambulanceEnRoute": "ಆಂಬುಲೆನ್ಸ್ ಮಾರ್ಗದಲ್ಲಿದೆ",
    "status.receivingLiveVitals": "ಲೈವ್ ವೈಟಲ್ಸ್ ಸ್ವೀಕರಿಸಲಾಗುತ್ತಿದೆ",
    "status.patientArrived": "ರೋಗಿ ತಲುಪಿದ್ದಾನೆ",
    "status.caseSubtitleDispatched": "ಆಂಬುಲೆನ್ಸ್ ಕಳುಹಿಸಲಾಗಿದೆ. ರೋಗಿ ಮಾನಿಟರಿಂಗ್ ಪಿಕಪ್ ನಂತರ ಆರಂಭವಾಗುತ್ತದೆ.",
    "status.caseSubtitleLoaded": "ರೋಗಿಯನ್ನು ಲೋಡ್ ಮಾಡಲಾಗಿದೆ. ಲೈವ್ ವೈಟಲ್ಸ್ ಆಸ್ಪತ್ರೆ ಇಂಟೇಕ್‌ಗೆ ಕಳುಹಿಸಲಾಗುತ್ತಿದೆ.",
    "status.caseSubtitleArrived": "ರೋಗಿ ಆಸ್ಪತ್ರೆಗೆ ತಲುಪಿದ್ದಾನೆ. ಇಂಟೇಕ್ ಮಾನಿಟರಿಂಗ್ ಮುಂದುವರಿಯುತ್ತದೆ.",
    "status.trafficProfileReady": "ನಿಜವಾದ ಆಸ್ಪತ್ರೆ ಮಾರ್ಗದಲ್ಲಿ {traffic}",
    "status.routeGenerated": "ಪ್ರಾಥಮಿಕ ಕಾರಿಡಾರ್ ಮಾರ್ಗ ಲೈವ್ ಸೃಷ್ಟಿಸಲಾಗಿದೆ",
    "status.noMappedTrafficSignals": "ಮಾರ್ಗ ಲೈವ್ ಇದೆ. ಈ ಮಾರ್ಗದಲ್ಲಿ ಮ್ಯಾಪ್ ಮಾಡಿದ ಟ್ರಾಫಿಕ್ ಸಿಗ್ನಲ್‌ಗಳು ಇಲ್ಲ.",
    "status.pendingControlPoints": "{count} ನಿಯಂತ್ರಣ ಬಿಂದುಗಳು ಉಳಿದಿವೆ",
    "status.greenCorridorCleared": "ಗ್ರೀನ್ ಕಾರಿಡಾರ್ ಕ್ಲಿಯರ್ ಆಗಿದೆ",
    "status.routeInstructionsUnavailable": "ಮಾರ್ಗ ಸೂಚನೆಗಳು ಲಭ್ಯವಿಲ್ಲ.",
    "status.useRouteMapToCoordinate": "ಕಾರಿಡಾರ್ ಕ್ಲಿಯರೆನ್ಸ್ ಸಮನ್ವಯಕ್ಕೆ ಮಾರ್ಗ ನಕ್ಷೆಯನ್ನು ಬಳಸಿ.",
    "status.arrived": "ತಲುಪಿದೆ",
    "status.ambulanceReachedHospital": "ಆಂಬುಲೆನ್ಸ್ ಆಸ್ಪತ್ರೆಗೆ ತಲುಪಿದೆ",
    "status.kmLeftTraffic": "{traffic} ಪರಿಸ್ಥಿತಿಯಲ್ಲಿ {km} ಕಿಮೀ ಉಳಿದಿದೆ",
    "status.distanceUnavailable": "ದೂರ ಲಭ್ಯವಿಲ್ಲ",
    "status.byRoadWithEta": "{distance} ಕಿಮೀ ರಸ್ತೆ ಮಾರ್ಗ • {eta} ನಿಮಿಷ",
    "status.byRoad": "{distance} ಕಿಮೀ ರಸ್ತೆ ಮಾರ್ಗ",
    "status.unknown": "ಅಪರಿಚಿತ",
    "status.notConfigured": "ಕಾನ್ಫಿಗರ್ ಆಗಿಲ್ಲ",
    "status.trafficSignal": "ಟ್ರಾಫಿಕ್ ಸಿಗ್ನಲ್",
    "status.noMappedTrafficSignalsList": "ಈ ಮಾರ್ಗದ ಬಳಿ ಮ್ಯಾಪ್ ಮಾಡಿದ ಟ್ರಾಫಿಕ್ ಸಿಗ್ನಲ್‌ಗಳು ಲಭ್ಯವಿಲ್ಲ.",
    "status.driverInstruction": "{instruction} {distance} ಕಿಮೀ",
    "status.clearRoadBeforeSegment": "ಸೆಗ್ಮೆಂಟ್ {segment} ತಲುಪುವ ಮೊದಲು {road} ಕ್ಲಿಯರ್ ಮಾಡಿ",
    "status.clearSignalBeforeCheckpoint": "ಚೆಕ್‌ಪಾಯಿಂಟ್ {checkpoint} ಮೊದಲು {label} ಕ್ಲಿಯರ್ ಮಾಡಿ",
    "status.clearedSignal": "{label} ಕ್ಲಿಯರ್ ಮಾಡಲಾಗಿದೆ",
    "log.location": "ಸ್ಥಳ",
    "log.pickupCoordinatesReceived": "ಪಿಕಪ್ ನಿರ್ದಿಷ್ಟಾಂಕಗಳು ಲಭ್ಯವಾದವು",
    "log.monitor": "ಮಾನ್ಿಟರ್",
    "log.liveVitalsConnected": "ಲೈವ್ ವೈಟಲ್ಸ್ ಸಂಪರ್ಕಗೊಂಡಿವೆ",
    "log.liveVitalsStopped": "ಲೈವ್ ವೈಟಲ್ಸ್ ನಿಂತಿವೆ",
    "log.corridorCleared": "ಕಾರಿಡಾರ್ ಕ್ಲಿಯರ್",
    "log.routeMap": "ಮಾರ್ಗ ನಕ್ಷೆ",
    "log.etaRefreshed": "ETA ರಿಫ್ರೆಶ್ ಆಗಿದೆ",
    "log.eta": "ETA",
    "log.hospital": "ಆಸ್ಪತ್ರೆ",
    "log.patient": "ರೋಗಿ",
    "log.sosCreated": "ಎಸ್‌ಒಎಸ್ ರಚಿಸಲಾಗಿದೆ",
    "log.ambulance": "ಆಂಬುಲೆನ್ಸ್",
    "log.traffic": "ಟ್ರಾಫಿಕ್",
    "log.trafficAlert": "ಟ್ರಾಫಿಕ್ ಅಲರ್ಟ್",
    "log.trafficAlertReason": "ಟ್ರಾಫಿಕ್ ಅಲರ್ಟ್ ಕಾರಣ",
    "log.authority": "ಅಧಿಕಾರಿ",
    "log.arrivalCountdown": "ಆಗಮನ ಕೌಂಟ್‌ಡೌನ್",
    "log.arrivedAtPickup": "ಪಿಕಪ್ ಸ್ಥಳ ತಲುಪಿದೆ",
    "log.loadedIntoAmbulance": "ಆಂಬುಲೆನ್ಸ್‌ಗೆ ಲೋಡ್ ಮಾಡಲಾಗಿದೆ",
    "log.patientReachedDestination": "ರೋಗಿ ಗಮ್ಯಸ್ಥಾನ ತಲುಪಿದ್ದಾನೆ"
  }
};

function t(key, replacements = {}) {
  const template = translations[currentLanguage]?.[key] ?? translations.en[key] ?? key;
  return Object.entries(replacements).reduce(
    (message, [token, value]) => message.replaceAll(`{${token}}`, String(value)),
    template,
  );
}

function applyStaticTranslations() {
  document.documentElement.lang = currentLanguage;
  document.querySelectorAll("[data-i18n]").forEach((node) => {
    node.textContent = t(node.dataset.i18n);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
    node.placeholder = t(node.dataset.i18nPlaceholder);
  });
  if (themeToggle) {
    themeToggle.textContent = currentTheme === "dark" ? t("controls.themeDark") : t("controls.themeLight");
  }
  if (locationStatus && !currentLocation && !activeCase) {
    locationStatus.textContent = t("status.locationNotShared");
  }
  if (hospitalCount && !currentLocation) {
    hospitalCount.textContent = t("status.waitingForLocation");
  }
  if (!activeCase) {
    fields.caseTitle.textContent = t("status.awaitingSos");
    fields.caseSubtitle.textContent = t("status.vitalsBeginAfterPickup");
    fields.journeyCaption.textContent = t("status.waitingForRouteLock");
    fields.trafficStatus.textContent = t("status.liveRouteFromOsrm");
    fields.intakeStatus.textContent = t("status.waitingForDispatch");
  }
  drawChart();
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
  if (activeCase) {
    updateCase(activeCase, { preserveLogs: true });
  }
}

const fields = {
  caseTitle: document.querySelector("#case-title"),
  caseSubtitle: document.querySelector("#case-subtitle"),
  requestId: document.querySelector("#request-id"),
  ambulanceUnit: document.querySelector("#ambulance-unit"),
  trafficLabel: document.querySelector("#traffic-label"),
  averageSpeed: document.querySelector("#average-speed"),
  eta: document.querySelector("#eta"),
  distance: document.querySelector("#distance"),
  remainingDistance: document.querySelector("#remaining-distance"),
  alertStatus: document.querySelector("#alert-status"),
  arrivalCountdown: document.querySelector("#arrival-countdown"),
  journeyCaption: document.querySelector("#journey-caption"),
  journeyProgressValue: document.querySelector("#journey-progress-value"),
  journeyProgressDetail: document.querySelector("#journey-progress-detail"),
  journeyProgressBar: document.querySelector("#journey-progress-bar"),
  trafficStatus: document.querySelector("#traffic-status"),
  intakeStatus: document.querySelector("#intake-status"),
  intakeHospital: document.querySelector("#intake-hospital"),
  intakeEmergency: document.querySelector("#intake-emergency"),
  intakeAuthority: document.querySelector("#intake-authority"),
  intakeNotes: document.querySelector("#intake-notes"),
  vitalStatus: document.querySelector("#vital-status"),
  heartRate: document.querySelector("#heart-rate"),
  bloodPressure: document.querySelector("#blood-pressure"),
  pulse: document.querySelector("#pulse"),
  spo2: document.querySelector("#spo2"),
  temperature: document.querySelector("#temperature"),
};

const ambulanceIcon = L.divIcon({
  className: "ambulance-emoji-icon",
  html: '<span class="ambulance-emoji" aria-hidden="true">🚑</span>',
  iconSize: [34, 34],
  iconAnchor: [17, 17],
  popupAnchor: [0, -16],
});

function initSurveillanceMap() {
  if (surveillanceMap) {
    return;
  }
  surveillanceMap = L.map("surveillance-map", { zoomControl: true }).setView([20.5937, 78.9629], 5);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(surveillanceMap);
}

function addLog(title, detail) {
  const item = document.createElement("li");
  const left = document.createElement("span");
  const right = document.createElement("strong");
  left.textContent = title;
  right.textContent = detail;
  item.append(left, right);
  eventLog.prepend(item);
}

function markWorkflow() {
  document.querySelectorAll("#status-strip span").forEach((step) => step.classList.add("is-done"));
}

function setWorkflowStage(activeIndex) {
  document.querySelectorAll("#status-strip span").forEach((step, index) => {
    step.classList.toggle("is-done", index <= activeIndex);
    step.classList.toggle("is-current", index === activeIndex);
  });
}

function initMap() {
  map = L.map("map", { zoomControl: true }).setView([20.5937, 78.9629], 5);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap contributors",
  }).addTo(map);
}

function setLocationMarker(location) {
  if (userMarker) {
    userMarker.setLatLng([location.lat, location.lng]);
  } else {
    userMarker = L.marker([location.lat, location.lng]).addTo(map).bindPopup("Pickup location");
  }
  map.setView([location.lat, location.lng], 14);
}

function clearHospitalMarkers() {
  hospitalMarkers.forEach((marker) => marker.remove());
  hospitalMarkers = [];
}

function setHospitalMarkers(hospitals) {
  clearHospitalMarkers();
  hospitals.forEach((hospital) => {
    const marker = L.marker([hospital.lat, hospital.lng]).addTo(map).bindPopup(hospital.name);
    hospitalMarkers.push(marker);
  });
}

function drawChart() {
  const width = chart.width;
  const height = chart.height;
  const leftPadding = 52;
  const rightPadding = 20;
  const topPadding = 18;
  const bottomPadding = 34;
  const plotWidth = width - leftPadding - rightPadding;
  const plotHeight = height - topPadding - bottomPadding;
  chartContext.clearRect(0, 0, width, height);
  chartContext.fillStyle = "#ffffff";
  chartContext.fillRect(0, 0, width, height);

  chartContext.strokeStyle = "#d9ded8";
  chartContext.lineWidth = 1;
  chartContext.font = "12px system-ui";
  chartContext.fillStyle = "#66706a";

  const yTicks = [50, 80, 110, 140, 170, 190];
  yTicks.forEach((tick) => {
    const y = topPadding + plotHeight - ((tick - 50) / (190 - 50)) * plotHeight;
    chartContext.beginPath();
    chartContext.moveTo(leftPadding, y);
    chartContext.lineTo(width - rightPadding, y);
    chartContext.stroke();
    chartContext.fillText(String(tick), 14, y + 4);
  });

  chartContext.beginPath();
  chartContext.moveTo(leftPadding, topPadding);
  chartContext.lineTo(leftPadding, height - bottomPadding);
  chartContext.lineTo(width - rightPadding, height - bottomPadding);
  chartContext.strokeStyle = "#aeb7c2";
  chartContext.stroke();

  chartContext.fillText("Vitals scale", 14, 14);
  chartContext.fillText("Time samples", width / 2 - 34, height - 8);
  chartContext.fillText("Earlier", leftPadding, height - 12);
  chartContext.fillText("Latest", width - rightPadding - 30, height - 12);

  if (heartSeries.length < 2) {
    chartContext.fillStyle = "#66706a";
    chartContext.font = "16px system-ui";
    chartContext.fillText("Waiting for vitals", leftPadding + 16, topPadding + 28);
    return;
  }

  const minValue = 50;
  const maxValue = 190;
  const step = plotWidth / Math.max(heartSeries.length - 1, 1);

  function pointY(value) {
    return topPadding + plotHeight - ((value - minValue) / (maxValue - minValue)) * plotHeight;
  }

  function drawSeries(series, color, lineWidth = 3, dash = []) {
    if (series.length < 2) {
      return;
    }

    chartContext.strokeStyle = color;
    chartContext.lineWidth = lineWidth;
    chartContext.setLineDash(dash);
    chartContext.beginPath();

    chartContext.moveTo(leftPadding, pointY(series[0]));
    for (let index = 0; index < series.length - 1; index += 1) {
      const currentX = leftPadding + index * step;
      const currentY = pointY(series[index]);
      const nextX = leftPadding + (index + 1) * step;
      const nextY = pointY(series[index + 1]);
      const controlX = (currentX + nextX) / 2;
      chartContext.quadraticCurveTo(currentX, currentY, controlX, (currentY + nextY) / 2);
      chartContext.quadraticCurveTo(nextX, nextY, nextX, nextY);
    }

    chartContext.stroke();
    chartContext.setLineDash([]);
  }

  drawSeries(heartSeries, "#c33131", 3.5);
  drawSeries(bloodPressureSeries, "#315d9a", 3, [8, 6]);
  drawSeries(spo2Series, "#007c72", 3);
}

function resetVitals(label = t("status.waitingForPatientLoading")) {
  fields.vitalStatus.textContent = label;
  fields.vitalStatus.className = "";
  fields.heartRate.textContent = "-";
  fields.bloodPressure.textContent = "-";
  fields.pulse.textContent = "-";
  fields.spo2.textContent = "-";
  fields.temperature.textContent = "-";
  heartSeries = [];
  spo2Series = [];
  bloodPressureSeries = [];
  drawChart();
}

function setVitalStatus(status) {
  fields.vitalStatus.textContent = status;
  fields.vitalStatus.className = `status-${status}`;
}

function updateVitals(data) {
  latestVitals = data;
  fields.heartRate.textContent = data.heart_rate;
  fields.bloodPressure.textContent = data.blood_pressure;
  fields.pulse.textContent = data.pulse;
  fields.spo2.textContent = data.spo2;
  fields.temperature.textContent = data.temperature_c;
  setVitalStatus(data.status);

  heartSeries.push(data.heart_rate);
  spo2Series.push(data.spo2);
  bloodPressureSeries.push(Number.parseInt(String(data.blood_pressure).split("/", 1)[0], 10) || 0);
  heartSeries = heartSeries.slice(-36);
  spo2Series = spo2Series.slice(-36);
  bloodPressureSeries = bloodPressureSeries.slice(-36);
  drawChart();
}

async function fetchJson(url, options) {
  const response = await fetch(url, options);
  const data = await response.json();
  if (!response.ok) {
    throw new Error(formatApiError(data.detail));
  }
  return data;
}

function formatApiError(detail) {
  if (!detail) {
    return t("status.requestFailed");
  }

  if (typeof detail === "string") {
    return detail;
  }

  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const field = Array.isArray(item.loc) ? item.loc.filter((part) => part !== "body").join(".") : "field";
        return `${field}: ${item.msg}`;
      })
      .join("; ");
  }

  return JSON.stringify(detail);
}

function escapeMarkup(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function renderHospitals(hospitals) {
  hospitalList.replaceChildren();
  hospitalCount.textContent = hospitals.length ? `${hospitals.length} found` : t("status.noHospitalsFound");

  hospitals.forEach((hospital) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "hospital-option";
    button.dataset.hospitalId = hospital.id;

    const name = document.createElement("strong");
    name.textContent = hospital.name;
    const distance = document.createElement("span");
    const etaLabel = hospital.route_eta_minutes != null ? ` • ${hospital.route_eta_minutes} min` : "";
    distance.textContent = hospital.distance_km != null
      ? hospital.route_eta_minutes != null
        ? t("status.byRoadWithEta", { distance: hospital.distance_km, eta: hospital.route_eta_minutes })
        : t("status.byRoad", { distance: hospital.distance_km })
      : t("status.distanceUnavailable");
    const address = document.createElement("small");
    address.textContent = hospital.address;

    button.append(name, distance, address);
    button.addEventListener("click", () => selectHospital(hospital));
    hospitalList.append(button);
  });
}

async function selectHospital(hospital) {
  selectedHospital = hospital;
  document.querySelectorAll(".hospital-option").forEach((button) => {
    button.classList.toggle("is-selected", button.dataset.hospitalId === hospital.id);
  });

  map.setView([hospital.lat, hospital.lng], 15);
  formMessage.textContent = t("status.checkingRouteEta");
  const eta = await fetchRouteEta(currentLocation, hospital);
  fields.eta.textContent = `${eta.eta_minutes} min`;
  fields.distance.textContent = `${eta.distance_km} km`;
  formMessage.textContent = t("status.selectedHospital", { hospital: hospital.name });
}

async function fetchRouteEta(location, hospital) {
  const params = new URLSearchParams({
    pickup_lat: location.lat,
    pickup_lng: location.lng,
    hospital_lat: hospital.lat,
    hospital_lng: hospital.lng,
  });
  if (hospital.includeControls) {
    params.set("include_controls", "true");
  }
  return fetchJson(`/api/eta?${params}`);
}

async function loadHospitals(location) {
  hospitalCount.textContent = t("status.searching");
  hospitalList.replaceChildren();
  const params = new URLSearchParams({ lat: location.lat, lng: location.lng });
  const data = await fetchJson(`/api/hospitals?${params}`);
  renderHospitals(data.hospitals);
  setHospitalMarkers(data.hospitals);

  if (!data.hospitals.length) {
    return;
  }
  await selectHospital(data.hospitals[0]);
}

function detectLocation() {
  if (!navigator.geolocation) {
    locationStatus.textContent = t("status.geolocationUnsupported");
    return;
  }

  locateButton.disabled = true;
  locationStatus.textContent = t("status.fetchingLocation");
  navigator.geolocation.getCurrentPosition(
    async (position) => {
      currentLocation = {
        lat: position.coords.latitude,
        lng: position.coords.longitude,
        accuracy: position.coords.accuracy,
      };
      setLocationMarker(currentLocation);
      locationStatus.textContent = t("status.locationLocked", { accuracy: Math.round(currentLocation.accuracy) });
      addLog(t("log.location"), t("log.pickupCoordinatesReceived"));
      try {
        await loadHospitals(currentLocation);
      } catch (error) {
        formMessage.textContent = error.message;
      } finally {
        locateButton.disabled = false;
      }
    },
    (error) => {
      locationStatus.textContent = error.message;
      locateButton.disabled = false;
    },
    { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
  );
}

function connectMonitor(requestId) {
  if (activeSocket) {
    activeSocket.close();
  }

  const protocol = window.location.protocol === "https:" ? "wss" : "ws";
  activeSocket = new WebSocket(`${protocol}://${window.location.host}/ws/monitor/${requestId}`);

  activeSocket.addEventListener("message", (event) => {
    const data = JSON.parse(event.data);
    if (data.error) {
      addLog("Monitor", data.error);
      return;
    }
    updateVitals(data);
  });

  activeSocket.addEventListener("open", () => addLog(t("log.monitor"), t("log.liveVitalsConnected")));
  activeSocket.addEventListener("close", () => addLog(t("log.monitor"), t("log.liveVitalsStopped")));
}

function formatDuration(seconds) {
  const remaining = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(remaining / 60);
  const secs = remaining % 60;
  return `${minutes}:${String(secs).padStart(2, "0")}`;
}

function formatKm(value) {
  return `${Number(value || 0).toFixed(1)} km`;
}

function trafficAlertSignature(alert) {
  return JSON.stringify({
    status: alert?.status || "",
    reason: alert?.reason || "",
    duration: alert?.duration_seconds || "",
  });
}

function syncTrafficAlert(alert, options = {}) {
  if (!alert) {
    return;
  }

  fields.alertStatus.textContent = alert.status || "-";
  fields.intakeAuthority.textContent = alert.recipient || t("status.notConfigured");

  const signature = trafficAlertSignature(alert);
  if (!options.silent && signature !== lastTrafficAlertSignature) {
    addLog(t("log.trafficAlert"), `${alert.provider || "twilio"}: ${alert.status || t("status.unknown")}`);
    if (alert.reason) {
      addLog(t("log.trafficAlertReason"), alert.reason);
    }
    if (alert.duration_seconds) {
      addLog("Traffic alert duration", `${alert.duration_seconds}s`);
    }
  }

  lastTrafficAlertSignature = signature;
  if (activeCase) {
    activeCase.traffic_alert = alert;
  }
}

function setJourneyProgress(coveredKm, totalKm) {
  const safeTotal = Math.max(Number(totalKm || 0), 0);
  const safeCovered = Math.min(safeTotal, Math.max(Number(coveredKm || 0), 0));
  const progress = safeTotal ? safeCovered / safeTotal : 0;

  fields.remainingDistance.textContent = formatKm(safeTotal - safeCovered);
  fields.journeyProgressValue.textContent = `${Math.round(progress * 100)}%`;
  fields.journeyProgressDetail.textContent = `${safeCovered.toFixed(1)} km of ${safeTotal.toFixed(1)} km covered`;
  fields.journeyProgressBar.style.width = `${Math.round(progress * 100)}%`;
}

function routeLatLngs(geometry) {
  if (!geometry || !Array.isArray(geometry.coordinates)) {
    return [];
  }
  return geometry.coordinates.map(([lng, lat]) => [lat, lng]);
}

function updateAmbulancePosition(progress) {
  if (!routeCoordinates.length || !ambulanceMarker) {
    return;
  }
  const index = Math.min(routeCoordinates.length - 1, Math.floor(progress * (routeCoordinates.length - 1)));
  ambulanceMarker.setLatLng(routeCoordinates[index]);
  updateControlPointClearance(progress);
}

function clearControlMarkers() {
  controlMarkers.forEach((entry) => entry.marker.remove());
  controlMarkers = [];
}

function controlLabel(point) {
  return `Signal: ${point.name}`;
}

function controlColor(point) {
  return "#c33131";
}

function renderControlPoints(points) {
  if (!trafficControls) {
    return;
  }
  trafficControls.replaceChildren();
  clearControlMarkers();

  if (!Array.isArray(points) || !points.length) {
    const item = document.createElement("li");
    item.textContent = "No mapped traffic signals found near this route.";
    trafficControls.append(item);
    fields.trafficStatus.textContent = t("status.noMappedTrafficSignals");
    return;
  }

  points.forEach((point, index) => {
    const item = document.createElement("li");
    item.dataset.controlId = point.id;
    item.textContent = `Clear ${controlLabel(point)} before checkpoint ${index + 1}`;
    trafficControls.append(item);

    const marker = L.circleMarker([point.lat, point.lng], {
      radius: 8,
      color: controlColor(point),
      weight: 3,
      fillColor: controlColor(point),
      fillOpacity: 0.78,
    })
      .addTo(surveillanceMap)
      .bindPopup(`${controlLabel(point)} - pending clearance`);

    controlMarkers.push({ marker, item, point, cleared: false });
  });

  fields.trafficStatus.textContent = `${points.length} mapped traffic signals pending clearance`;
}

function updateControlPointClearance(progress) {
  controlMarkers.forEach((entry) => {
    if (entry.cleared || progress < entry.point.route_progress) {
      return;
    }

    entry.cleared = true;
    entry.marker.setStyle({ color: "#2d7d46", fillColor: "#2d7d46" });
    entry.marker.setPopupContent(`${controlLabel(entry.point)} - cleared`);
    entry.item.classList.add("is-cleared");
    entry.item.textContent = `Cleared ${controlLabel(entry.point)}`;
    addLog("Corridor cleared", controlLabel(entry.point));
  });

  const pending = controlMarkers.filter((entry) => !entry.cleared).length;
  if (controlMarkers.length) {
    fields.trafficStatus.textContent = pending ? t("status.pendingControlPoints", { count: pending }) : t("status.greenCorridorCleared");
  }
}

function renderCorridorSteps(steps) {
  if (!driverRoute || !controlCorridor) {
    return;
  }
  driverRoute.replaceChildren();
  controlCorridor.replaceChildren();

  if (!Array.isArray(steps) || !steps.length) {
    const driverItem = document.createElement("li");
    driverItem.textContent = t("status.routeInstructionsUnavailable");
    driverRoute.append(driverItem);
    const controlItem = document.createElement("li");
    controlItem.textContent = t("status.useRouteMapToCoordinate");
    controlCorridor.append(controlItem);
    return;
  }

  steps.forEach((step, index) => {
    const driverItem = document.createElement("li");
    driverItem.textContent = `${step.instruction} for ${step.distance_km} km`;
    driverRoute.append(driverItem);

    const controlItem = document.createElement("li");
    controlItem.textContent = `Clear ${step.road_name} before ambulance reaches segment ${index + 1}`;
    controlCorridor.append(controlItem);
  });
}

async function loadSurveillanceRoute(requestData) {
  initSurveillanceMap();
  const route = await fetchRouteEta(
    { lat: requestData.pickup_lat, lng: requestData.pickup_lng },
    { lat: requestData.hospital_lat, lng: requestData.hospital_lng, includeControls: true },
  );

  routeCoordinates = routeLatLngs(route.geometry);
  transportDurationSeconds = Number(route.duration_seconds || requestData.route_duration_seconds || route.eta_minutes * 60);
  transportDistanceKm = Number(route.distance_km || requestData.route_distance_km || 0);
  transportAverageSpeedKmh = Number(route.average_speed_kmh || requestData.average_speed_kmh || 0);
  fields.distance.textContent = `${route.distance_km} km`;
  fields.eta.textContent = formatDuration(transportDurationSeconds);
  fields.remainingDistance.textContent = formatKm(transportDistanceKm);
  fields.trafficLabel.textContent = route.traffic_label || requestData.traffic_label || "-";
  fields.averageSpeed.textContent = transportAverageSpeedKmh ? `${transportAverageSpeedKmh} km/h` : "-";
  fields.journeyCaption.textContent = `${route.traffic_label || "Traffic profile ready"} across the actual hospital route`;
  fields.trafficStatus.textContent = "Priority corridor route generated live";
  setJourneyProgress(0, transportDistanceKm);
  renderCorridorSteps(route.corridor_steps);

  if (routeLine) routeLine.remove();
  if (ambulanceMarker) ambulanceMarker.remove();
  if (pickupMarker) pickupMarker.remove();
  if (destinationMarker) destinationMarker.remove();
  clearControlMarkers();

  if (routeCoordinates.length) {
    routeLine = L.polyline(routeCoordinates, { color: "#c33131", weight: 6, opacity: 0.84 }).addTo(surveillanceMap);
    pickupMarker = L.marker(routeCoordinates[0]).addTo(surveillanceMap).bindPopup("Pickup");
    destinationMarker = L.marker(routeCoordinates[routeCoordinates.length - 1]).addTo(surveillanceMap).bindPopup(requestData.hospital_name);
    ambulanceMarker = L.marker(routeCoordinates[0], { icon: ambulanceIcon }).addTo(surveillanceMap).bindPopup("Ambulance");
    surveillanceMap.fitBounds(routeLine.getBounds(), { padding: [26, 26] });
    setTimeout(() => surveillanceMap.invalidateSize(), 100);
  }

  renderControlPoints(route.control_points);

  return route;
}

function startEtaRefresh(requestId) {
  if (activeEtaTimer) {
    clearInterval(activeEtaTimer);
  }

  async function refreshEta() {
    try {
      const eta = await fetchJson(`/api/requests/${requestId}/eta`);
      if (!transportStartedAt) {
        fields.eta.textContent = `${eta.eta_minutes} min`;
      }
      transportDurationSeconds = Number(eta.duration_seconds || transportDurationSeconds);
      transportDistanceKm = Number(eta.distance_km || transportDistanceKm);
      transportAverageSpeedKmh = Number(eta.average_speed_kmh || transportAverageSpeedKmh);
      fields.distance.textContent = `${eta.distance_km} km`;
      fields.remainingDistance.textContent = formatKm(transportDistanceKm);
      fields.trafficLabel.textContent = eta.traffic_label || fields.trafficLabel.textContent;
      fields.averageSpeed.textContent = transportAverageSpeedKmh ? `${transportAverageSpeedKmh} km/h` : fields.averageSpeed.textContent;
      syncTrafficAlert(eta.traffic_alert);
      addLog(t("log.etaRefreshed"), `${eta.eta_minutes} min`);
    } catch (error) {
      addLog(t("log.eta"), error.message);
    }
  }

  activeEtaTimer = setInterval(refreshEta, etaRefreshMs);
}

function startTransportCountdown() {
  if (activeTransportTimer) {
    clearInterval(activeTransportTimer);
  }

  transportStartedAt = Date.now();
  activeTransportTimer = setInterval(() => {
    const elapsedSeconds = (Date.now() - transportStartedAt) / 1000;
    const travelledKm = Math.min(transportDistanceKm, (transportAverageSpeedKmh * elapsedSeconds) / 3600);
    const remainingKm = Math.max(0, transportDistanceKm - travelledKm);
    const remainingSeconds = transportAverageSpeedKmh ? (remainingKm / transportAverageSpeedKmh) * 3600 : 0;
    fields.eta.textContent = remainingSeconds > 0 ? formatDuration(remainingSeconds) : t("status.arrived");
    fields.journeyCaption.textContent =
      remainingKm > 0
        ? t("status.kmLeftTraffic", { km: remainingKm.toFixed(1), traffic: fields.trafficLabel.textContent.toLowerCase() })
        : t("status.ambulanceReachedHospital");
    setJourneyProgress(travelledKm, transportDistanceKm);
    updateAmbulancePosition(transportDistanceKm ? travelledKm / transportDistanceKm : 1);

    if (remainingSeconds <= 0) {
      clearInterval(activeTransportTimer);
      activeTransportTimer = undefined;
      addLog(t("log.hospital"), t("log.patientReachedDestination"));
      fields.caseSubtitle.textContent = t("status.caseSubtitleArrived");
      fields.intakeStatus.textContent = t("status.patientArrived");
      setJourneyProgress(transportDistanceKm, transportDistanceKm);
    }
  }, 1000);
}

function startArrivalCountdown(seconds) {
  if (activeCountdownTimer) {
    clearInterval(activeCountdownTimer);
  }

  let remaining = Number(seconds || arrivalCountdownSeconds);
  fields.arrivalCountdown.textContent = `${remaining}s`;
  addLog(t("log.arrivalCountdown"), `${remaining}s`);
  resetVitals(t("status.enRoute"));

  activeCountdownTimer = setInterval(() => {
    remaining -= 1;
    fields.arrivalCountdown.textContent = remaining > 0 ? `${remaining}s` : "Arrived";

    if (remaining <= 0) {
      clearInterval(activeCountdownTimer);
      activeCountdownTimer = undefined;
      fields.caseSubtitle.textContent = t("status.caseSubtitleLoaded");
      fields.intakeStatus.textContent = t("status.receivingLiveVitals");
      addLog(t("log.ambulance"), t("log.arrivedAtPickup"));
      addLog(t("log.patient"), t("log.loadedIntoAmbulance"));
      setWorkflowStage(3);
      connectMonitor(fields.requestId.textContent);
      startTransportCountdown();
    }
  }, 1000);
}

function updateCase(requestData, options = {}) {
  activeCase = requestData;
  latestVitals = undefined;
  requestStage.classList.add("is-hidden");
  surveillanceStage.classList.remove("is-hidden");
  window.scrollTo({ top: 0, behavior: "smooth" });
  fields.caseTitle.textContent = `${requestData.patient_name} - ${requestData.emergency_type}`;
  fields.caseSubtitle.textContent = t("status.caseSubtitleDispatched");
  fields.requestId.textContent = requestData.id;
  fields.ambulanceUnit.textContent = requestData.ambulance_unit;
  fields.trafficLabel.textContent = requestData.traffic_label || "-";
  fields.averageSpeed.textContent = requestData.average_speed_kmh ? `${requestData.average_speed_kmh} km/h` : "-";
  fields.eta.textContent = `${requestData.eta_minutes} min`;
  fields.distance.textContent = `${requestData.route_distance_km} km`;
  fields.remainingDistance.textContent = `${requestData.route_distance_km} km`;
  fields.arrivalCountdown.textContent = `${requestData.arrival_countdown_seconds || arrivalCountdownSeconds}s`;
  fields.journeyCaption.textContent = t("status.waitingForRouteLock");
  setJourneyProgress(0, Number(requestData.route_distance_km || 0));
  fields.intakeStatus.textContent = t("status.ambulanceEnRoute");
  fields.intakeHospital.textContent = requestData.hospital_name;
  fields.intakeEmergency.textContent = requestData.emergency_type;
  fields.intakeNotes.textContent = requestData.critical_notes || "-";

  resetVitals(t("status.enRoute"));
  setWorkflowStage(2);
  if (!options.preserveLogs) {
    addLog(t("log.sosCreated"), requestData.id);
    addLog(t("log.ambulance"), `${requestData.ambulance_unit}, ETA ${requestData.eta_minutes} min`);
    addLog(t("log.hospital"), requestData.hospital_name);
    addLog(t("log.traffic"), `${requestData.traffic_label} at ${requestData.average_speed_kmh} km/h`);
    syncTrafficAlert(requestData.traffic_alert, { silent: false });
    if (requestData.traffic_alert.recipient) {
      addLog(t("log.authority"), requestData.traffic_alert.recipient);
    }
  } else {
    syncTrafficAlert(requestData.traffic_alert, { silent: true });
  }
  loadSurveillanceRoute(requestData).catch((error) => addLog(t("log.routeMap"), error.message));
  startEtaRefresh(requestData.id);
  startArrivalCountdown(requestData.arrival_countdown_seconds);
}

async function loadConfig() {
  const config = await fetchJson("/api/config");
  etaRefreshMs = Math.max(Number(config.eta_refresh_seconds || 20), 5) * 1000;
  arrivalCountdownSeconds = Math.max(Number(config.arrival_countdown_seconds || 60), 1);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentLocation) {
    formMessage.textContent = t("status.shareLocationFirst");
    return;
  }
  if (!selectedHospital) {
    formMessage.textContent = t("status.selectHospitalFirst");
    return;
  }

  submitButton.disabled = true;
  formMessage.textContent = t("status.creatingEmergencyRequest");

  const formData = Object.fromEntries(new FormData(form).entries());
  const payload = {
    patient_name: formData.patient_name || "Emergency patient",
    emergency_type: formData.emergency_type,
    critical_notes: formData.critical_notes || "",
    contact_phone: formData.contact_phone || "",
    area: selectedHospital.address || "Current location",
    pickup_address: `GPS ${currentLocation.lat.toFixed(6)}, ${currentLocation.lng.toFixed(6)}`,
    pickup_lat: currentLocation.lat,
    pickup_lng: currentLocation.lng,
    hospital_name: selectedHospital.name,
    hospital_address: selectedHospital.address,
    hospital_lat: selectedHospital.lat,
    hospital_lng: selectedHospital.lng,
    hospital_place_id: selectedHospital.id,
  };

  try {
    const data = await fetchJson("/api/sos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    formMessage.textContent = t("status.ambulanceDispatched");
    updateCase(data);
  } catch (error) {
    formMessage.textContent = error.message;
  } finally {
    submitButton.disabled = false;
  }
});

locateButton.addEventListener("click", detectLocation);
if (languageSelect) {
  languageSelect.value = currentLanguage;
  languageSelect.addEventListener("change", (event) => setLanguage(event.target.value));
}
if (themeToggle) {
  themeToggle.addEventListener("click", () => setTheme(currentTheme === "dark" ? "light" : "dark"));
}

setTheme(currentTheme);
initMap();
applyStaticTranslations();
loadConfig().catch((error) => {
  formMessage.textContent = error.message;
});
drawChart();
