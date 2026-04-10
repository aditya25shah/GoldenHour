from __future__ import annotations

import asyncio
from io import BytesIO
import json
import math
import os
import random
import sqlite3
import requests
from datetime import UTC, datetime
from html import escape
from pathlib import Path
from typing import Any
from uuid import uuid4

from dotenv import load_dotenv
from faker import Faker
from fastapi import FastAPI, Form, HTTPException, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

try:
    from twilio.base.exceptions import TwilioRestException
    from twilio.rest import Client as TwilioClient
except ImportError:  # pragma: no cover - lets local simulation work without Twilio.
    TwilioClient = None
    TwilioRestException = Exception


BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
DATA_DIR = BASE_DIR / "data"

load_dotenv(BASE_DIR / ".env")
settings_path_value = os.getenv("APP_SETTINGS_PATH")
SETTINGS_PATH = Path(settings_path_value) if settings_path_value else DATA_DIR / "settings.json"
if not SETTINGS_PATH.is_absolute():
    SETTINGS_PATH = BASE_DIR / SETTINGS_PATH
database_path_value = os.getenv("APP_DB_PATH")
DB_PATH = Path(database_path_value) if database_path_value else DATA_DIR / "goldenhour.db"
if not DB_PATH.is_absolute():
    DB_PATH = BASE_DIR / DB_PATH

app = FastAPI(title="GoldenHour Ambulance Surveillance MVP")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ALLOW_ORIGINS", "*").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

fake = Faker()
requests_store: dict[str, dict[str, Any]] = {}
FINAL_TWILIO_STATUSES = {"completed", "busy", "failed", "no-answer", "canceled"}


class SosRequest(BaseModel):
    patient_name: str = Field(default="Emergency patient", min_length=2, max_length=80)
    emergency_type: str = Field(..., min_length=2, max_length=80)
    critical_notes: str = Field(default="", max_length=1000)
    area: str = Field(default="Current location", min_length=2, max_length=1000)
    pickup_address: str = Field(default="Current GPS location", min_length=2, max_length=500)
    pickup_lat: float = Field(..., ge=-90, le=90)
    pickup_lng: float = Field(..., ge=-180, le=180)
    hospital_name: str = Field(..., min_length=2, max_length=120)
    hospital_address: str = Field(default="", max_length=1000)
    hospital_lat: float = Field(..., ge=-90, le=90)
    hospital_lng: float = Field(..., ge=-180, le=180)
    hospital_place_id: str = Field(default="", max_length=120)
    contact_phone: str = Field(default="", max_length=30)


class StatusUpdate(BaseModel):
    status: str = Field(..., min_length=2, max_length=40)


class HospitalAdminLogin(BaseModel):
    hospital_name: str = Field(..., min_length=2, max_length=160)
    password: str = Field(..., min_length=1, max_length=64)


class HospitalReportRequest(BaseModel):
    hospital_name: str = Field(..., min_length=2, max_length=160)
    password: str = Field(..., min_length=1, max_length=64)
    request_id: str = Field(..., min_length=2, max_length=40)


def now_iso() -> str:
    return datetime.now(UTC).isoformat()


def load_settings() -> dict[str, Any]:
    if not SETTINGS_PATH.exists():
        raise RuntimeError(f"Settings file not found: {SETTINGS_PATH}")

    with SETTINGS_PATH.open("r", encoding="utf-8") as settings_file:
        settings = json.load(settings_file)

    required_keys = {"emergency_types", "traffic_authorities", "external_services", "alert_message_template"}
    missing_keys = required_keys.difference(settings)
    if missing_keys:
        raise RuntimeError(f"Settings file is missing: {', '.join(sorted(missing_keys))}")

    return settings


def settings() -> dict[str, Any]:
    return load_settings()


def db_connection() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db() -> None:
    with db_connection() as connection:
        connection.executescript(
            """
            CREATE TABLE IF NOT EXISTS hospitals (
                hospital_id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                address TEXT,
                phone TEXT,
                lat REAL,
                lng REAL,
                last_seen_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS hospital_cases (
                case_id INTEGER PRIMARY KEY AUTOINCREMENT,
                hospital_id TEXT NOT NULL,
                request_id TEXT NOT NULL,
                patient_name TEXT NOT NULL,
                contact_phone TEXT,
                emergency_type TEXT,
                critical_notes TEXT,
                pickup_address TEXT,
                ambulance_unit TEXT,
                status TEXT NOT NULL,
                is_primary INTEGER NOT NULL DEFAULT 0,
                route_distance_km REAL,
                eta_minutes INTEGER,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                last_vitals_json TEXT,
                UNIQUE(hospital_id, request_id)
            );

            CREATE TABLE IF NOT EXISTS vital_readings (
                reading_id INTEGER PRIMARY KEY AUTOINCREMENT,
                request_id TEXT NOT NULL,
                hospital_id TEXT NOT NULL,
                timestamp TEXT NOT NULL,
                heart_rate INTEGER NOT NULL,
                blood_pressure TEXT NOT NULL,
                pulse INTEGER NOT NULL,
                spo2 INTEGER NOT NULL,
                temperature_c REAL NOT NULL,
                status TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_hospital_cases_hospital_id ON hospital_cases (hospital_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_hospital_cases_request_id ON hospital_cases (request_id);
            CREATE INDEX IF NOT EXISTS idx_vital_readings_request_id ON vital_readings (request_id, timestamp DESC);
            """
        )


def upsert_hospital(cursor: sqlite3.Cursor, hospital: dict[str, Any]) -> None:
    cursor.execute(
        """
        INSERT INTO hospitals (hospital_id, name, address, phone, lat, lng, last_seen_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(hospital_id) DO UPDATE SET
            name = excluded.name,
            address = excluded.address,
            phone = excluded.phone,
            lat = excluded.lat,
            lng = excluded.lng,
            last_seen_at = excluded.last_seen_at
        """,
        (
            hospital["id"],
            hospital["name"],
            hospital.get("address", ""),
            hospital.get("phone", ""),
            hospital.get("lat"),
            hospital.get("lng"),
            now_iso(),
        ),
    )


def persist_hospital_case(request_data: dict[str, Any], hospital: dict[str, Any]) -> None:
    with db_connection() as connection:
        cursor = connection.cursor()
        upsert_hospital(cursor, hospital)
        cursor.execute(
            "DELETE FROM hospital_cases WHERE request_id = ? AND hospital_id != ?",
            (request_data["id"], hospital["id"]),
        )
        cursor.execute(
            """
            DELETE FROM vital_readings
            WHERE request_id = ? AND hospital_id != ?
            """,
            (request_data["id"], hospital["id"]),
        )
        cursor.execute(
            """
            INSERT INTO hospital_cases (
                hospital_id,
                request_id,
                patient_name,
                contact_phone,
                emergency_type,
                critical_notes,
                pickup_address,
                ambulance_unit,
                status,
                is_primary,
                route_distance_km,
                eta_minutes,
                created_at,
                updated_at,
                last_vitals_json
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(hospital_id, request_id) DO UPDATE SET
                patient_name = excluded.patient_name,
                contact_phone = excluded.contact_phone,
                emergency_type = excluded.emergency_type,
                critical_notes = excluded.critical_notes,
                pickup_address = excluded.pickup_address,
                ambulance_unit = excluded.ambulance_unit,
                status = excluded.status,
                is_primary = excluded.is_primary,
                route_distance_km = excluded.route_distance_km,
                eta_minutes = excluded.eta_minutes,
                updated_at = excluded.updated_at
            """,
            (
                hospital["id"],
                request_data["id"],
                request_data["patient_name"],
                request_data.get("contact_phone", ""),
                request_data["emergency_type"],
                request_data.get("critical_notes", ""),
                request_data.get("pickup_address", ""),
                request_data.get("ambulance_unit", ""),
                request_data.get("status", "ambulance_dispatched"),
                1,
                request_data.get("route_distance_km"),
                request_data.get("eta_minutes"),
                request_data["created_at"],
                request_data["updated_at"],
                None,
            ),
        )


def persist_case_status(request_id: str, status: str) -> None:
    with db_connection() as connection:
        connection.execute(
            "UPDATE hospital_cases SET status = ?, updated_at = ? WHERE request_id = ?",
            (status, now_iso(), request_id),
        )


def persist_vitals_snapshot(request_id: str, reading: dict[str, Any]) -> None:
    vitals_payload = json.dumps(reading)
    with db_connection() as connection:
        hospital_rows = connection.execute(
            "SELECT hospital_id FROM hospital_cases WHERE request_id = ?",
            (request_id,),
        ).fetchall()
        for row in hospital_rows:
            connection.execute(
                """
                INSERT INTO vital_readings (
                    request_id, hospital_id, timestamp, heart_rate, blood_pressure, pulse, spo2, temperature_c, status
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    request_id,
                    row["hospital_id"],
                    reading["timestamp"],
                    reading["heart_rate"],
                    reading["blood_pressure"],
                    reading["pulse"],
                    reading["spo2"],
                    reading["temperature_c"],
                    reading["status"],
                ),
            )
        connection.execute(
            """
            UPDATE hospital_cases
            SET status = ?, updated_at = ?, last_vitals_json = ?
            WHERE request_id = ?
            """,
            ("receiving_live_vitals", reading["timestamp"], vitals_payload, request_id),
        )


def hospital_network_history(lat: float, lng: float, limit: int = 10, record_limit: int = 4) -> list[dict[str, Any]]:
    nearby = query_nearby_hospitals(lat, lng)[:limit]
    if not nearby:
        return []

    nearby_ids = [hospital["id"] for hospital in nearby]
    placeholders = ",".join("?" for _ in nearby_ids)
    with db_connection() as connection:
        history_rows = connection.execute(
            f"""
            SELECT
                hospital_id,
                request_id,
                patient_name,
                contact_phone,
                emergency_type,
                critical_notes,
                ambulance_unit,
                status,
                is_primary,
                route_distance_km,
                eta_minutes,
                created_at,
                updated_at,
                last_vitals_json
            FROM hospital_cases
            WHERE hospital_id IN ({placeholders})
            ORDER BY updated_at DESC, created_at DESC
            """,
            nearby_ids,
        ).fetchall()

    history_by_hospital: dict[str, list[dict[str, Any]]] = {hospital_id: [] for hospital_id in nearby_ids}
    for row in history_rows:
        hospital_records = history_by_hospital[row["hospital_id"]]
        if len(hospital_records) >= record_limit:
            continue
        hospital_records.append(
            {
                "request_id": row["request_id"],
                "patient_name": row["patient_name"],
                "contact_phone": row["contact_phone"],
                "emergency_type": row["emergency_type"],
                "critical_notes": row["critical_notes"],
                "ambulance_unit": row["ambulance_unit"],
                "status": row["status"],
                "is_primary": bool(row["is_primary"]),
                "route_distance_km": row["route_distance_km"],
                "eta_minutes": row["eta_minutes"],
                "created_at": row["created_at"],
                "updated_at": row["updated_at"],
                "last_vitals": json.loads(row["last_vitals_json"]) if row["last_vitals_json"] else None,
            }
        )

    for hospital in nearby:
        hospital["patient_history"] = history_by_hospital.get(hospital["id"], [])
        hospital["patient_count"] = len(history_by_hospital.get(hospital["id"], []))

    return nearby


def hospital_by_name(hospital_name: str) -> sqlite3.Row | None:
    with db_connection() as connection:
        return connection.execute(
            """
            SELECT hospital_id, name, address, phone, lat, lng, last_seen_at
            FROM hospitals
            WHERE lower(name) = lower(?)
            ORDER BY last_seen_at DESC
            LIMIT 1
            """,
            (hospital_name.strip(),),
        ).fetchone()


def hospital_admin_records(hospital_id: str, case_limit: int = 25, vitals_limit: int = 40) -> dict[str, Any]:
    with db_connection() as connection:
        hospital_row = connection.execute(
            """
            SELECT hospital_id, name, address, phone, lat, lng, last_seen_at
            FROM hospitals
            WHERE hospital_id = ?
            """,
            (hospital_id,),
        ).fetchone()
        if hospital_row is None:
            raise HTTPException(status_code=404, detail="Hospital not found")

        case_rows = connection.execute(
            """
            SELECT
                request_id,
                patient_name,
                contact_phone,
                emergency_type,
                critical_notes,
                pickup_address,
                ambulance_unit,
                status,
                route_distance_km,
                eta_minutes,
                created_at,
                updated_at,
                last_vitals_json
            FROM hospital_cases
            WHERE hospital_id = ?
            ORDER BY updated_at DESC, created_at DESC
            LIMIT ?
            """,
            (hospital_id, case_limit),
        ).fetchall()

        cases = []
        for row in case_rows:
            vital_rows = connection.execute(
                """
                SELECT timestamp, heart_rate, blood_pressure, pulse, spo2, temperature_c, status
                FROM vital_readings
                WHERE hospital_id = ? AND request_id = ?
                ORDER BY timestamp DESC
                LIMIT ?
                """,
                (hospital_id, row["request_id"], vitals_limit),
            ).fetchall()
            vital_history = [
                {
                    "timestamp": vital_row["timestamp"],
                    "heart_rate": vital_row["heart_rate"],
                    "blood_pressure": vital_row["blood_pressure"],
                    "pulse": vital_row["pulse"],
                    "spo2": vital_row["spo2"],
                    "temperature_c": vital_row["temperature_c"],
                    "status": vital_row["status"],
                }
                for vital_row in reversed(vital_rows)
            ]
            cases.append(
                {
                    "request_id": row["request_id"],
                    "patient_name": row["patient_name"],
                    "contact_phone": row["contact_phone"],
                    "emergency_type": row["emergency_type"],
                    "critical_notes": row["critical_notes"],
                    "pickup_address": row["pickup_address"],
                    "ambulance_unit": row["ambulance_unit"],
                    "status": row["status"],
                    "route_distance_km": row["route_distance_km"],
                    "eta_minutes": row["eta_minutes"],
                    "created_at": row["created_at"],
                    "updated_at": row["updated_at"],
                    "last_vitals": json.loads(row["last_vitals_json"]) if row["last_vitals_json"] else None,
                    "vital_history": vital_history,
                }
            )

    return {
        "hospital": {
            "hospital_id": hospital_row["hospital_id"],
            "name": hospital_row["name"],
            "address": hospital_row["address"],
            "phone": hospital_row["phone"],
            "lat": hospital_row["lat"],
            "lng": hospital_row["lng"],
            "last_seen_at": hospital_row["last_seen_at"],
        },
        "cases": cases,
    }


def hospital_admin_case(hospital_id: str, request_id: str, vitals_limit: int = 120) -> dict[str, Any]:
    records = hospital_admin_records(hospital_id, case_limit=100, vitals_limit=vitals_limit)
    request_id_normalized = request_id.strip().upper()
    for patient_case in records["cases"]:
        if patient_case["request_id"].strip().upper() == request_id_normalized:
            return {"hospital": records["hospital"], "case": patient_case}
    raise HTTPException(status_code=404, detail="Patient case not found for this hospital")


def average(values: list[float]) -> float | None:
    if not values:
        return None
    return sum(values) / len(values)


def parse_blood_pressure(value: str) -> tuple[int, int] | None:
    try:
        systolic_text, diastolic_text = str(value or "").split("/", 1)
        systolic = int(systolic_text)
        diastolic = int(diastolic_text)
    except (ValueError, TypeError):
        return None
    return systolic, diastolic


def summarize_vital_history(vital_history: list[dict[str, Any]]) -> dict[str, Any] | None:
    if not vital_history:
        return None

    heart_rates = [reading["heart_rate"] for reading in vital_history if isinstance(reading.get("heart_rate"), int)]
    pulses = [reading["pulse"] for reading in vital_history if isinstance(reading.get("pulse"), int)]
    spo2_values = [reading["spo2"] for reading in vital_history if isinstance(reading.get("spo2"), int)]
    temperatures = [float(reading["temperature_c"]) for reading in vital_history if reading.get("temperature_c") is not None]
    blood_pressures = [parse_blood_pressure(reading.get("blood_pressure", "")) for reading in vital_history]
    blood_pressures = [reading for reading in blood_pressures if reading]

    def metric_summary(values: list[float], unit: str, digits: int = 0) -> dict[str, Any]:
        return {
            "low": round(min(values), digits),
            "high": round(max(values), digits),
            "average": round(average(values) or 0, digits),
            "unit": unit,
        }

    summary: dict[str, Any] = {}
    if heart_rates:
        summary["heart_rate"] = metric_summary(heart_rates, "bpm")
    if pulses:
        summary["pulse"] = metric_summary(pulses, "bpm")
    if spo2_values:
        summary["spo2"] = metric_summary(spo2_values, "%")
    if temperatures:
        summary["temperature"] = metric_summary(temperatures, "C", digits=1)
    if blood_pressures:
        systolic_values = [reading[0] for reading in blood_pressures]
        diastolic_values = [reading[1] for reading in blood_pressures]
        summary["blood_pressure"] = {
            "low": f"{min(systolic_values)}/{min(diastolic_values)}",
            "high": f"{max(systolic_values)}/{max(diastolic_values)}",
            "average": f"{round(average(systolic_values) or 0)}/{round(average(diastolic_values) or 0)}",
            "unit": "",
        }

    return summary or None


def sanitize_filename(value: str) -> str:
    cleaned = "".join(char if char.isalnum() or char in {"-", "_"} else "-" for char in value.strip().lower())
    return "-".join(part for part in cleaned.split("-") if part) or "report"


def draw_metric_chart(pdf: canvas.Canvas, x: float, y: float, width: float, height: float, vital_history: list[dict[str, Any]]) -> None:
    heart_rates = [reading["heart_rate"] for reading in vital_history if isinstance(reading.get("heart_rate"), int)]
    spo2_values = [reading["spo2"] for reading in vital_history if isinstance(reading.get("spo2"), int)]
    systolic_values = [
        blood_pressure[0]
        for blood_pressure in [parse_blood_pressure(reading.get("blood_pressure", "")) for reading in vital_history]
        if blood_pressure
    ]
    all_values = heart_rates + spo2_values + systolic_values
    if len(all_values) < 2:
        pdf.setFont("Helvetica", 10)
        pdf.setFillColor(colors.HexColor("#5c6963"))
        pdf.drawString(x, y + height / 2, "Not enough vitals data for graph.")
        return

    min_value = min(min(all_values), 70)
    max_value = max(max(all_values), 180)
    value_range = max(max_value - min_value, 20)
    padding = 28

    def point_y(value: float) -> float:
        return y + padding + ((value - min_value) / value_range) * (height - padding * 2)

    def draw_series(values: list[float], stroke_color: colors.Color, dash: list[int] | None = None) -> None:
        if len(values) < 2:
            return
        pdf.setStrokeColor(stroke_color)
        pdf.setLineWidth(2.2)
        pdf.setDash(dash or [])
        step_x = (width - padding * 2) / max(len(values) - 1, 1)
        for index in range(len(values) - 1):
            x1 = x + padding + index * step_x
            x2 = x + padding + (index + 1) * step_x
            pdf.line(x1, point_y(values[index]), x2, point_y(values[index + 1]))
        pdf.setDash([])

    pdf.setFillColor(colors.HexColor("#f7faf8"))
    pdf.roundRect(x, y, width, height, 10, fill=1, stroke=0)
    pdf.setStrokeColor(colors.HexColor("#d7dfda"))
    pdf.setLineWidth(0.8)
    for tick in range(5):
        value = min_value + (value_range * tick / 4)
        tick_y = y + padding + ((value - min_value) / value_range) * (height - padding * 2)
        pdf.line(x + padding, tick_y, x + width - padding, tick_y)
        pdf.setFillColor(colors.HexColor("#6a7670"))
        pdf.setFont("Helvetica", 8)
        pdf.drawString(x + 6, tick_y - 3, str(round(value)))
    pdf.setStrokeColor(colors.HexColor("#a9b5ae"))
    pdf.line(x + padding, y + padding, x + padding, y + height - padding)
    pdf.line(x + padding, y + padding, x + width - padding, y + padding)
    draw_series(heart_rates, colors.HexColor("#c33131"))
    draw_series(systolic_values, colors.HexColor("#315d9a"), dash=[6, 4])
    draw_series(spo2_values, colors.HexColor("#0e6f67"))
    pdf.setFont("Helvetica", 8)
    pdf.setFillColor(colors.HexColor("#6a7670"))
    pdf.drawString(x + padding, y + 10, "Earlier")
    pdf.drawRightString(x + width - padding, y + 10, "Latest")


def build_case_report_pdf(hospital: dict[str, Any], patient_case: dict[str, Any]) -> bytes:
    buffer = BytesIO()
    pdf = canvas.Canvas(buffer, pagesize=A4)
    width, height = A4
    margin = 40
    top = height - margin
    summary = summarize_vital_history(patient_case.get("vital_history", []))

    def line(label: str, value: str, y: float) -> float:
        pdf.setFont("Helvetica-Bold", 10)
        pdf.setFillColor(colors.HexColor("#18201d"))
        pdf.drawString(margin, y, label)
        pdf.setFont("Helvetica", 10)
        pdf.drawString(margin + 120, y, value)
        return y - 16

    pdf.setTitle(f"GoldenHour Report {patient_case['request_id']}")
    pdf.setFillColor(colors.HexColor("#c33131"))
    pdf.setFont("Helvetica-Bold", 20)
    pdf.drawString(margin, top, "GoldenHour Patient Transfer Report")
    pdf.setFillColor(colors.HexColor("#5c6963"))
    pdf.setFont("Helvetica", 10)
    pdf.drawRightString(width - margin, top + 2, datetime.now().strftime("%d %b %Y %H:%M"))

    y = top - 34
    pdf.setFillColor(colors.HexColor("#18201d"))
    pdf.setFont("Helvetica-Bold", 13)
    pdf.drawString(margin, y, "Hospital")
    y -= 18
    y = line("Name", hospital["name"], y)
    y = line("Address", hospital.get("address") or "Address unavailable", y)
    y = line("Phone", hospital.get("phone") or "Not available", y)

    y -= 10
    pdf.setFont("Helvetica-Bold", 13)
    pdf.drawString(margin, y, "Patient Case")
    y -= 18
    y = line("Patient", patient_case["patient_name"], y)
    y = line("Request ID", patient_case["request_id"], y)
    y = line("Emergency", patient_case.get("emergency_type") or "Unknown emergency", y)
    y = line("Status", patient_case.get("status") or "-", y)
    y = line("Pickup", patient_case.get("pickup_address") or "Unknown", y)
    y = line(
        "Route",
        f"{patient_case.get('route_distance_km') or '-'} km | ETA {patient_case.get('eta_minutes') or '-'} min",
        y,
    )
    y = line("Ambulance", patient_case.get("ambulance_unit") or "Unknown", y)
    y = line("Contact", patient_case.get("contact_phone") or "Not shared", y)

    notes = patient_case.get("critical_notes") or "No critical notes"
    y -= 4
    pdf.setFont("Helvetica-Bold", 10)
    pdf.drawString(margin, y, "Critical Notes")
    y -= 14
    pdf.setFont("Helvetica", 10)
    for segment in notes[:320].splitlines() or [notes[:320]]:
        pdf.drawString(margin, y, segment[:92])
        y -= 13

    y -= 10
    pdf.setFont("Helvetica-Bold", 13)
    pdf.drawString(margin, y, "Vitals Summary")
    y -= 20

    if summary:
        summary_items = [
            ("Blood Pressure", summary.get("blood_pressure")),
            ("Oxygen Level", summary.get("spo2")),
            ("Heart Rate", summary.get("heart_rate")),
            ("Pulse", summary.get("pulse")),
            ("Temperature", summary.get("temperature")),
        ]
        for label, values in summary_items:
            if not values:
                continue
            pdf.setFillColor(colors.HexColor("#f7faf8"))
            pdf.roundRect(margin, y - 34, width - margin * 2, 42, 8, fill=1, stroke=0)
            pdf.setFillColor(colors.HexColor("#18201d"))
            pdf.setFont("Helvetica-Bold", 10)
            pdf.drawString(margin + 10, y - 8, label)
            pdf.setFont("Helvetica", 9)
            pdf.drawString(margin + 150, y - 8, f"Low: {values['low']}{values['unit']}")
            pdf.drawString(margin + 280, y - 8, f"High: {values['high']}{values['unit']}")
            pdf.drawString(margin + 410, y - 8, f"Average: {values['average']}{values['unit']}")
            y -= 50
    else:
        pdf.setFont("Helvetica", 10)
        pdf.drawString(margin, y, "No vitals summary available yet.")
        y -= 20

    y -= 4
    pdf.setFont("Helvetica-Bold", 13)
    pdf.drawString(margin, y, "Vitals Trend")
    y -= 166
    draw_metric_chart(pdf, margin, y, width - margin * 2, 150, patient_case.get("vital_history", []))

    pdf.setFillColor(colors.HexColor("#5c6963"))
    pdf.setFont("Helvetica", 8)
    pdf.drawString(margin, 24, "Generated by GoldenHour for hospital handoff and patient print records.")
    pdf.showPage()
    pdf.save()
    return buffer.getvalue()


def authority_for_area(area: str) -> dict[str, str] | None:
    normalized_area = area.strip().lower()
    for authority in settings()["traffic_authorities"]:
        if authority["area"].strip().lower() == normalized_area:
            return authority
    return None


def external_config() -> dict[str, Any]:
    configured_settings = settings()["external_services"]
    configured_overpass_urls = configured_settings.get("overpass_urls") or [configured_settings.get("overpass_url")]
    env_overpass_urls = os.getenv("OVERPASS_URLS")
    return {
        "overpass_urls": [url.strip() for url in env_overpass_urls.split(",")] if env_overpass_urls else configured_overpass_urls,
        "nominatim_search_url": os.getenv("NOMINATIM_SEARCH_URL") or configured_settings["nominatim_search_url"],
        "osrm_route_url": os.getenv("OSRM_ROUTE_URL") or configured_settings["osrm_route_url"],
        "hospital_search_radius_m": int(os.getenv("HOSPITAL_SEARCH_RADIUS_M") or configured_settings["hospital_search_radius_m"]),
        "hospital_result_limit": int(os.getenv("HOSPITAL_RESULT_LIMIT") or configured_settings["hospital_result_limit"]),
    }


def distance_km(start_lat: float, start_lng: float, end_lat: float, end_lng: float) -> float:
    radius_km = 6371.0
    lat_delta = math.radians(end_lat - start_lat)
    lng_delta = math.radians(end_lng - start_lng)
    start_lat_rad = math.radians(start_lat)
    end_lat_rad = math.radians(end_lat)
    a = (
        math.sin(lat_delta / 2) ** 2
        + math.cos(start_lat_rad) * math.cos(end_lat_rad) * math.sin(lng_delta / 2) ** 2
    )
    return radius_km * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def format_address(tags: dict[str, Any]) -> str:
    address_parts = [
        tags.get("addr:housenumber"),
        tags.get("addr:street"),
        tags.get("addr:suburb"),
        tags.get("addr:city") or tags.get("addr:town") or tags.get("addr:village"),
        tags.get("addr:postcode"),
    ]
    return ", ".join(part for part in address_parts if part) or tags.get("operator") or "Address not listed"


def normalize_hospital(element: dict[str, Any], origin_lat: float, origin_lng: float) -> dict[str, Any] | None:
    lat = element.get("lat") or element.get("center", {}).get("lat")
    lng = element.get("lon") or element.get("center", {}).get("lon")
    tags = element.get("tags", {})
    name = tags.get("name")
    if lat is None or lng is None or not name:
        return None

    distance = distance_km(origin_lat, origin_lng, lat, lng)
    return {
        "id": f"{element['type']}/{element['id']}",
        "name": name,
        "address": format_address(tags),
        "lat": lat,
        "lng": lng,
        "distance_km": round(distance, 2),
        "straight_line_distance_km": round(distance, 2),
        "emergency": tags.get("emergency") == "yes",
        "phone": tags.get("phone") or tags.get("contact:phone") or "",
    }


def enrich_hospitals_with_route_metrics(origin_lat: float, origin_lng: float, hospitals: list[dict[str, Any]]) -> list[dict[str, Any]]:
    enriched_hospitals = []
    for hospital in hospitals:
        enriched_hospital = dict(hospital)
        try:
            eta = route_eta_minutes(origin_lat, origin_lng, hospital["lat"], hospital["lng"])
            enriched_hospital["route_distance_km"] = eta["distance_km"]
            enriched_hospital["route_eta_minutes"] = eta["eta_minutes"]
            enriched_hospital["distance_km"] = eta["distance_km"]
        except HTTPException:
            enriched_hospital["route_distance_km"] = enriched_hospital.get("distance_km")
            enriched_hospital["route_eta_minutes"] = None
        enriched_hospitals.append(enriched_hospital)

    enriched_hospitals.sort(
        key=lambda hospital: hospital.get("route_distance_km")
        if hospital.get("route_distance_km") is not None
        else hospital.get("straight_line_distance_km", float("inf"))
    )
    return enriched_hospitals


def query_nearby_hospitals(lat: float, lng: float) -> list[dict[str, Any]]:
    config = external_config()
    radius_m = config["hospital_search_radius_m"]
    limit = config["hospital_result_limit"]
    hospitals = query_nominatim_hospitals(lat, lng, radius_m, limit)
    if hospitals:
        return enrich_hospitals_with_route_metrics(lat, lng, hospitals[:limit])

    overpass_query = f"""
    [out:json][timeout:15];
    nwr["amenity"="hospital"](around:{radius_m},{lat},{lng});
    out center tags {limit * 3};
    """

    response_data = None
    for overpass_url in config["overpass_urls"]:
        try:
            response = requests.post(overpass_url, data={"data": overpass_query}, timeout=20)
            response.raise_for_status()
            response_data = response.json()
            break
        except requests.RequestException as exc:
            response_data = None

    if response_data is not None:
        seen_names = set()
        for element in response_data.get("elements", []):
            hospital = normalize_hospital(element, lat, lng)
            if not hospital:
                continue
            duplicate_key = hospital["name"].strip().lower()
            if duplicate_key in seen_names:
                continue
            seen_names.add(duplicate_key)
            hospitals.append(hospital)

    hospitals.sort(key=lambda hospital: hospital["distance_km"])
    return enrich_hospitals_with_route_metrics(lat, lng, hospitals[:limit])


def query_nominatim_hospitals(lat: float, lng: float, radius_m: int, limit: int) -> list[dict[str, Any]]:
    config = external_config()
    lat_delta = radius_m / 111_320
    lng_delta = radius_m / (111_320 * max(math.cos(math.radians(lat)), 0.1))
    viewbox = f"{lng - lng_delta},{lat + lat_delta},{lng + lng_delta},{lat - lat_delta}"
    params = {
        "format": "jsonv2",
        "q": "hospital",
        "bounded": 1,
        "viewbox": viewbox,
        "limit": limit * 3,
        "addressdetails": 1,
    }
    headers = {"User-Agent": os.getenv("HTTP_USER_AGENT", "GoldenHourMVP/1.0")}

    try:
        response = requests.get(config["nominatim_search_url"], params=params, headers=headers, timeout=15)
        response.raise_for_status()
    except requests.RequestException as exc:
        raise HTTPException(status_code=502, detail=f"Hospital lookup failed: {exc}") from exc

    hospitals = []
    seen_names = set()
    for item in response.json():
        hospital_lat = float(item["lat"])
        hospital_lng = float(item["lon"])
        address = item.get("address", {})
        name = item.get("name") or item.get("display_name", "").split(",", 1)[0]
        if not name:
            continue
        duplicate_key = name.strip().lower()
        if duplicate_key in seen_names:
            continue
        seen_names.add(duplicate_key)
        hospitals.append(
            {
                "id": f"nominatim/{item['place_id']}",
                "name": name,
                "address": item.get("display_name", "Address not listed"),
                "lat": hospital_lat,
                "lng": hospital_lng,
                "distance_km": round(distance_km(lat, lng, hospital_lat, hospital_lng), 2),
                "straight_line_distance_km": round(distance_km(lat, lng, hospital_lat, hospital_lng), 2),
                "emergency": False,
                "phone": address.get("phone", ""),
            }
        )

    return hospitals


def traffic_profile_for_route(distance_km: float, base_duration_seconds: int) -> dict[str, Any]:
    current_hour = datetime.now().hour
    rush_hour_multiplier = 0.3 if current_hour in {8, 9, 10, 17, 18, 19, 20} else 0.12
    distance_multiplier = min(distance_km / 18, 0.32)
    urban_stop_multiplier = 0.08 if distance_km <= 6 else 0.04
    total_multiplier = 1 + rush_hour_multiplier + distance_multiplier + urban_stop_multiplier
    adjusted_duration_seconds = max(60, math.ceil(base_duration_seconds * total_multiplier))
    average_speed_kmh = round(distance_km / max(adjusted_duration_seconds / 3600, 1 / 3600), 1)

    if total_multiplier >= 1.34:
        traffic_label = "Med traffic"
    else:
        traffic_label = "Easy traffic"

    return {
        "traffic_label": traffic_label,
        "traffic_multiplier": round(total_multiplier, 2),
        "average_speed_kmh": average_speed_kmh,
        "simulated_duration_seconds": adjusted_duration_seconds,
        "simulated_eta_minutes": max(1, math.ceil(adjusted_duration_seconds / 60)),
    }


def route_eta_minutes(
    start_lat: float,
    start_lng: float,
    end_lat: float,
    end_lng: float,
    include_geometry: bool = False,
    include_control_points: bool = False,
) -> dict[str, Any]:
    config = external_config()
    url = f"{config['osrm_route_url']}/{start_lng},{start_lat};{end_lng},{end_lat}"
    params = {
        "overview": "full" if include_geometry else "false",
        "geometries": "geojson",
        "alternatives": "false",
        "steps": "true" if include_geometry else "false",
    }

    try:
        response = requests.get(url, params=params, timeout=15)
        response.raise_for_status()
        data = response.json()
    except requests.RequestException as exc:
        raise HTTPException(status_code=502, detail=f"ETA lookup failed: {exc}") from exc

    routes = data.get("routes", [])
    if not routes:
        raise HTTPException(status_code=404, detail="No road route found for selected hospital")

    route = routes[0]
    base_duration_seconds = math.ceil(route["duration"])
    distance_km = round(route["distance"] / 1000, 2)
    traffic_profile = traffic_profile_for_route(distance_km, base_duration_seconds)
    route_data = {
        "eta_minutes": traffic_profile["simulated_eta_minutes"],
        "duration_seconds": traffic_profile["simulated_duration_seconds"],
        "distance_km": distance_km,
        "base_eta_minutes": max(1, math.ceil(base_duration_seconds / 60)),
        "base_duration_seconds": base_duration_seconds,
        "traffic_label": traffic_profile["traffic_label"],
        "traffic_multiplier": traffic_profile["traffic_multiplier"],
        "average_speed_kmh": traffic_profile["average_speed_kmh"],
        "updated_at": now_iso(),
    }
    if include_geometry:
        geometry = route.get("geometry")
        route_data["geometry"] = geometry
        route_data["corridor_steps"] = route_corridor_steps(route)
        route_data["control_points"] = query_route_control_points(geometry) if include_control_points else []
    return route_data


def query_route_control_points(geometry: dict[str, Any] | None) -> list[dict[str, Any]]:
    coordinates = (geometry or {}).get("coordinates") or []
    if not coordinates:
        return []

    lats = [lat for _, lat in coordinates]
    lngs = [lng for lng, _ in coordinates]
    padding = 0.003
    south = min(lats) - padding
    west = min(lngs) - padding
    north = max(lats) + padding
    east = max(lngs) + padding
    query = f"""
    [out:json][timeout:12];
    (
      node["highway"="traffic_signals"]({south},{west},{north},{east});
    );
    out center tags 80;
    """

    response_data = None
    for overpass_url in external_config()["overpass_urls"]:
        try:
            response = requests.post(overpass_url, data={"data": query}, timeout=15)
            response.raise_for_status()
            response_data = response.json()
            break
        except requests.RequestException:
            response_data = None

    if response_data is None:
        return []

    points = []
    seen = set()
    for element in response_data.get("elements", []):
        lat = element.get("lat") or element.get("center", {}).get("lat")
        lng = element.get("lon") or element.get("center", {}).get("lon")
        if lat is None or lng is None:
            continue
        nearest = nearest_route_position(lat, lng, coordinates)
        if nearest["distance_km"] > 0.18:
            continue
        tags = element.get("tags", {})
        if tags.get("highway") != "traffic_signals":
            continue
        point_type = "traffic_signal"
        name = tags.get("name") or "Traffic signal"
        point_id = f"{element['type']}/{element['id']}"
        if point_id in seen:
            continue
        seen.add(point_id)
        points.append(
            {
                "id": point_id,
                "type": point_type,
                "name": name,
                "lat": lat,
                "lng": lng,
                "distance_from_route_km": nearest["distance_km"],
                "route_progress": nearest["progress"],
                "status": "pending_clearance",
            }
        )

    points.sort(key=lambda point: point["route_progress"])
    return points[:40]


def nearest_route_position(lat: float, lng: float, coordinates: list[list[float]]) -> dict[str, float]:
    best_index = 0
    best_distance = float("inf")
    for index, (route_lng, route_lat) in enumerate(coordinates):
        candidate_distance = distance_km(lat, lng, route_lat, route_lng)
        if candidate_distance < best_distance:
            best_distance = candidate_distance
            best_index = index
    progress = best_index / max(len(coordinates) - 1, 1)
    return {"distance_km": best_distance, "progress": progress}


def route_corridor_steps(route: dict[str, Any]) -> list[dict[str, Any]]:
    corridor_steps = []
    for leg in route.get("legs", []):
        for step in leg.get("steps", []):
            road_name = step.get("name") or "Unnamed road"
            maneuver = step.get("maneuver", {})
            instruction = " ".join(
                part for part in [maneuver.get("modifier"), maneuver.get("type"), f"onto {road_name}"] if part
            )
            corridor_steps.append(
                {
                    "road_name": road_name,
                    "instruction": instruction.strip().capitalize(),
                    "distance_km": round(step.get("distance", 0) / 1000, 2),
                    "duration_seconds": math.ceil(step.get("duration", 0)),
                    "maneuver": maneuver.get("type", "continue"),
                    "location": maneuver.get("location"),
                }
            )

    return [step for step in corridor_steps if step["distance_km"] > 0][:12]


def build_alert_message(request_data: dict[str, Any], authority: dict[str, str] | None) -> str:
    area = authority["area"] if authority else request_data["area"]
    template = os.getenv("TWILIO_ALERT_TEMPLATE", settings()["alert_message_template"])
    return template.format(
        request_id=request_data["id"],
        area=area,
        patient_name=request_data["patient_name"],
        emergency_type=request_data["emergency_type"],
        pickup_address=request_data["pickup_address"],
        hospital_name=request_data["hospital_name"],
        critical_notes=request_data["critical_notes"] or "No critical notes provided",
    )


def voice_twiml(message: str | None = None) -> str:
    spoken_message = message or os.getenv("TWILIO_ALERT_TEMPLATE", settings()["alert_message_template"])
    return f'<?xml version="1.0" encoding="UTF-8"?><Response><Say>{escape(spoken_message)}</Say></Response>'


def update_request_alert_by_sid(call_sid: str, **updates: Any) -> dict[str, Any] | None:
    for request_data in requests_store.values():
        alert_record = request_data.get("traffic_alert")
        if not isinstance(alert_record, dict) or alert_record.get("sid") != call_sid:
            continue
        alert_record.update({key: value for key, value in updates.items() if value not in (None, "")})
        alert_record["updated_at"] = now_iso()
        request_data["updated_at"] = now_iso()
        return alert_record
    return None


def callback_base_url(request: Request | None = None) -> str | None:
    configured_base_url = os.getenv("PUBLIC_BASE_URL", "").strip().rstrip("/")
    if configured_base_url:
        return configured_base_url
    if request is None:
        return None
    host = request.headers.get("host")
    if not host:
        return None
    return f"{request.url.scheme}://{host}"


def refresh_traffic_alert_status(request_data: dict[str, Any]) -> dict[str, Any]:
    alert_record = request_data.get("traffic_alert")
    if not isinstance(alert_record, dict):
        return {}

    if alert_record.get("provider") != "twilio-call":
        return alert_record

    call_sid = alert_record.get("sid")
    current_status = str(alert_record.get("status") or "").lower()
    if not call_sid or current_status in FINAL_TWILIO_STATUSES:
        return alert_record

    account_sid = os.getenv("TWILIO_ACCOUNT_SID")
    auth_token = os.getenv("TWILIO_AUTH_TOKEN")
    if not all([account_sid, auth_token]) or TwilioClient is None:
        return alert_record

    try:
        call = TwilioClient(account_sid, auth_token).calls(call_sid).fetch()
    except TwilioRestException as exc:
        alert_record.update({"status": "status-check-failed", "reason": str(exc), "updated_at": now_iso()})
        return alert_record

    updated_status = call.status or alert_record.get("status")
    alert_record.update(
        {
            "status": updated_status,
            "duration_seconds": call.duration,
            "updated_at": now_iso(),
        }
    )
    if getattr(call, "date_updated", None):
        alert_record["provider_updated_at"] = call.date_updated.isoformat()
    return alert_record


def send_traffic_alert(request_data: dict[str, Any]) -> dict[str, Any]:
    authority = authority_for_area(request_data["area"])
    recipient = os.getenv("TWILIO_TRAFFIC_AUTHORITY_TO") or (authority or {}).get("phone")
    sender = os.getenv("TWILIO_FROM_NUMBER")
    account_sid = os.getenv("TWILIO_ACCOUNT_SID")
    auth_token = os.getenv("TWILIO_AUTH_TOKEN")
    voice_url = os.getenv("TWILIO_VOICE_URL")
    message = build_alert_message(request_data, authority)

    alert_record = {
        "authority_area": (authority or {}).get("area", request_data["area"]),
        "recipient": recipient,
        "message": message,
        "provider": "simulated-call",
        "status": "simulated",
        "created_at": now_iso(),
        "updated_at": now_iso(),
    }

    if not all([account_sid, auth_token, recipient, sender]) or TwilioClient is None:
        alert_record["reason"] = "Twilio credentials are not fully configured"
        return alert_record

    try:
        client = TwilioClient(account_sid, auth_token)
        status_callback = callback_base_url().rstrip("/") + "/twilio/status" if callback_base_url() else None
        create_kwargs: dict[str, Any] = {
            "to": recipient,
            "from_": sender,
            "status_callback_event": ["initiated", "ringing", "answered", "completed"],
            "status_callback_method": "POST",
        }
        if status_callback:
            create_kwargs["status_callback"] = status_callback
        if voice_url:
            create_kwargs["url"] = voice_url
        else:
            create_kwargs["twiml"] = voice_twiml(message)
        call = client.calls.create(**create_kwargs)
        alert_record.update(
            {
                "provider": "twilio-call",
                "status": call.status,
                "sid": call.sid,
                "status_callback_url": status_callback,
            }
        )
    except TwilioRestException as exc:
        alert_record.update({"provider": "twilio", "status": "failed", "reason": str(exc)})

    return alert_record


def risk_profile(emergency_type: str) -> dict[str, tuple[int, int]]:
    normalized = emergency_type.lower()
    if "heart" in normalized:
        return {"heart_rate": (105, 145), "systolic": (130, 180), "diastolic": (85, 120), "spo2": (86, 96)}
    if "respiratory" in normalized:
        return {"heart_rate": (95, 135), "systolic": (105, 150), "diastolic": (70, 100), "spo2": (78, 92)}
    if "stroke" in normalized:
        return {"heart_rate": (85, 125), "systolic": (140, 190), "diastolic": (85, 125), "spo2": (88, 97)}
    if "trauma" in normalized or "accident" in normalized:
        return {"heart_rate": (100, 150), "systolic": (90, 145), "diastolic": (60, 95), "spo2": (84, 97)}
    return {"heart_rate": (82, 132), "systolic": (105, 165), "diastolic": (65, 105), "spo2": (86, 98)}


def reading_status(heart_rate: int, systolic: int, spo2: int) -> str:
    if heart_rate >= 135 or systolic >= 170 or spo2 <= 84:
        return "critical"
    if heart_rate >= 115 or systolic >= 150 or spo2 <= 90:
        return "watch"
    return "stable"


def telemetry_reading(request_data: dict[str, Any]) -> dict[str, Any]:
    profile = risk_profile(request_data["emergency_type"])
    heart_rate = random.randint(*profile["heart_rate"])
    systolic = random.randint(*profile["systolic"])
    diastolic = random.randint(*profile["diastolic"])
    spo2 = random.randint(*profile["spo2"])
    pulse = max(heart_rate + random.randint(-4, 5), 35)
    temperature = round(random.uniform(36.0, 39.5), 1)

    return {
        "request_id": request_data["id"],
        "timestamp": now_iso(),
        "patient_alias": fake.name(),
        "heart_rate": heart_rate,
        "blood_pressure": f"{systolic}/{diastolic}",
        "pulse": pulse,
        "spo2": spo2,
        "temperature_c": temperature,
        "status": reading_status(heart_rate, systolic, spo2),
    }


init_db()


@app.get("/api/config")
def get_config() -> dict[str, Any]:
    configured_settings = settings()
    return {
        "traffic_authorities": configured_settings["traffic_authorities"],
        "eta_refresh_seconds": float(os.getenv("ETA_REFRESH_SECONDS", "20")),
        "arrival_countdown_seconds": int(os.getenv("ARRIVAL_COUNTDOWN_SECONDS", "60")),
    }


@app.get("/health")
def healthcheck() -> dict[str, str]:
    return {"status": "ok"}


@app.get("/twilio/voice")
def twilio_voice() -> Response:
    return Response(content=voice_twiml(), media_type="application/xml")


@app.post("/twilio/status")
def twilio_status(
    CallSid: str = Form(...),
    CallStatus: str = Form(...),
    CallDuration: str | None = Form(default=None),
    To: str | None = Form(default=None),
    ErrorCode: str | None = Form(default=None),
    ErrorMessage: str | None = Form(default=None),
) -> dict[str, str]:
    reason = None
    if ErrorCode or ErrorMessage:
        reason = " | ".join(part for part in [f"Error {ErrorCode}" if ErrorCode else None, ErrorMessage] if part)
    update_request_alert_by_sid(
        CallSid,
        status=CallStatus,
        duration_seconds=CallDuration,
        recipient=To,
        reason=reason,
        provider_updated_at=now_iso(),
    )
    return {"status": "ok"}


@app.get("/api/hospitals")
def nearby_hospitals(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
) -> dict[str, Any]:
    return {"hospitals": query_nearby_hospitals(lat, lng)}


@app.get("/api/hospital-network")
def get_hospital_network(
    lat: float = Query(..., ge=-90, le=90),
    lng: float = Query(..., ge=-180, le=180),
    limit: int = Query(default=10, ge=1, le=10),
) -> dict[str, Any]:
    return {"hospitals": hospital_network_history(lat, lng, limit=limit)}


@app.post("/api/admin/login")
def hospital_admin_login(payload: HospitalAdminLogin) -> dict[str, Any]:
    if payload.password != "1234":
        raise HTTPException(status_code=401, detail="Invalid hospital credentials")

    hospital = hospital_by_name(payload.hospital_name)
    if hospital is None:
        raise HTTPException(status_code=404, detail="Hospital not found")

    return hospital_admin_records(hospital["hospital_id"])


@app.post("/api/admin/report")
def hospital_admin_report(payload: HospitalReportRequest) -> Response:
    if payload.password != "1234":
        raise HTTPException(status_code=401, detail="Invalid hospital credentials")

    hospital = hospital_by_name(payload.hospital_name)
    if hospital is None:
        raise HTTPException(status_code=404, detail="Hospital not found")

    report_data = hospital_admin_case(hospital["hospital_id"], payload.request_id)
    pdf_bytes = build_case_report_pdf(report_data["hospital"], report_data["case"])
    filename = f"{sanitize_filename(report_data['case']['patient_name'])}-{sanitize_filename(report_data['case']['request_id'])}.pdf"
    headers = {"Content-Disposition": f'attachment; filename="{filename}"'}
    return Response(content=pdf_bytes, media_type="application/pdf", headers=headers)


@app.get("/api/eta")
def get_eta(
    pickup_lat: float = Query(..., ge=-90, le=90),
    pickup_lng: float = Query(..., ge=-180, le=180),
    hospital_lat: float = Query(..., ge=-90, le=90),
    hospital_lng: float = Query(..., ge=-180, le=180),
    include_controls: bool = Query(default=False),
) -> dict[str, Any]:
    return route_eta_minutes(
        pickup_lat,
        pickup_lng,
        hospital_lat,
        hospital_lng,
        include_geometry=True,
        include_control_points=include_controls,
    )


@app.post("/api/sos", status_code=201)
def create_sos(payload: SosRequest) -> dict[str, Any]:
    request_id = uuid4().hex[:10].upper()
    request_data = payload.model_dump()
    selected_hospital = {
        "id": payload.hospital_place_id or f"manual/{payload.hospital_name.strip().lower().replace(' ', '-')}",
        "name": payload.hospital_name,
        "address": payload.hospital_address,
        "phone": "",
        "lat": payload.hospital_lat,
        "lng": payload.hospital_lng,
    }
    eta = route_eta_minutes(
        payload.pickup_lat,
        payload.pickup_lng,
        payload.hospital_lat,
        payload.hospital_lng,
        include_geometry=True,
    )
    corridor_roads = []
    for step in eta.get("corridor_steps", []):
        road_name = step["road_name"]
        if road_name not in corridor_roads:
            corridor_roads.append(road_name)
    request_data.update(
        {
            "id": request_id,
            "status": "ambulance_dispatched",
            "created_at": now_iso(),
            "updated_at": now_iso(),
            "ambulance_unit": fake.license_plate(),
            "eta_minutes": eta["eta_minutes"],
            "route_duration_seconds": eta["duration_seconds"],
            "base_route_duration_seconds": eta["base_duration_seconds"],
            "route_distance_km": eta["distance_km"],
            "distance_remaining_km": eta["distance_km"],
            "traffic_label": eta["traffic_label"],
            "traffic_multiplier": eta["traffic_multiplier"],
            "average_speed_kmh": eta["average_speed_kmh"],
            "eta_updated_at": eta["updated_at"],
            "arrival_countdown_seconds": int(os.getenv("ARRIVAL_COUNTDOWN_SECONDS", "60")),
            "green_corridor_roads": corridor_roads[:8],
        }
    )
    request_data["traffic_alert"] = send_traffic_alert(request_data)
    requests_store[request_id] = request_data
    persist_hospital_case(request_data, selected_hospital)
    return request_data


@app.get("/api/requests")
def list_requests() -> list[dict[str, Any]]:
    return sorted(requests_store.values(), key=lambda request: request["created_at"], reverse=True)


@app.get("/api/requests/{request_id}")
def get_request(request_id: str) -> dict[str, Any]:
    request_data = requests_store.get(request_id.upper())
    if not request_data:
        raise HTTPException(status_code=404, detail="Emergency request not found")
    refresh_traffic_alert_status(request_data)
    return request_data


@app.patch("/api/requests/{request_id}/status")
def update_status(request_id: str, payload: StatusUpdate) -> dict[str, Any]:
    request_data = requests_store.get(request_id.upper())
    if not request_data:
        raise HTTPException(status_code=404, detail="Emergency request not found")
    request_data["status"] = payload.status
    request_data["updated_at"] = now_iso()
    persist_case_status(request_id.upper(), payload.status)
    return request_data


@app.get("/api/requests/{request_id}/eta")
def get_request_eta(request_id: str) -> dict[str, Any]:
    request_data = requests_store.get(request_id.upper())
    if not request_data:
        raise HTTPException(status_code=404, detail="Emergency request not found")
    refresh_traffic_alert_status(request_data)

    eta = route_eta_minutes(
        request_data["pickup_lat"],
        request_data["pickup_lng"],
        request_data["hospital_lat"],
        request_data["hospital_lng"],
    )
    request_data["eta_minutes"] = eta["eta_minutes"]
    request_data["route_duration_seconds"] = eta["duration_seconds"]
    request_data["base_route_duration_seconds"] = eta["base_duration_seconds"]
    request_data["route_distance_km"] = eta["distance_km"]
    request_data["distance_remaining_km"] = eta["distance_km"]
    request_data["traffic_label"] = eta["traffic_label"]
    request_data["traffic_multiplier"] = eta["traffic_multiplier"]
    request_data["average_speed_kmh"] = eta["average_speed_kmh"]
    request_data["eta_updated_at"] = eta["updated_at"]
    request_data["updated_at"] = now_iso()
    persist_hospital_case(
        request_data,
        {
            "id": request_data["hospital_place_id"] or f"manual/{request_data['hospital_name'].strip().lower().replace(' ', '-')}",
            "name": request_data["hospital_name"],
            "address": request_data.get("hospital_address", ""),
            "phone": "",
            "lat": request_data["hospital_lat"],
            "lng": request_data["hospital_lng"],
        },
    )
    eta["traffic_alert"] = request_data.get("traffic_alert", {})
    return eta


@app.websocket("/ws/monitor/{request_id}")
async def monitor_patient(websocket: WebSocket, request_id: str) -> None:
    await websocket.accept()
    request_data = requests_store.get(request_id.upper())
    if not request_data:
        await websocket.send_json({"error": "Emergency request not found"})
        await websocket.close(code=1008)
        return

    try:
        while True:
            reading = telemetry_reading(request_data)
            reading["eta_minutes"] = request_data.get("eta_minutes")
            reading["eta_updated_at"] = request_data.get("eta_updated_at")
            persist_vitals_snapshot(request_id.upper(), reading)
            await websocket.send_json(reading)
            await asyncio.sleep(float(os.getenv("TELEMETRY_INTERVAL_SECONDS", "1.5")))
    except WebSocketDisconnect:
        return


@app.get("/")
def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/admin")
def admin_index() -> FileResponse:
    return FileResponse(STATIC_DIR / "admin.html")


app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


if __name__ == "__main__":
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=int(os.getenv("PORT", "8000")))
