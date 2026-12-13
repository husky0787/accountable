from __future__ import annotations

import argparse
from datetime import date, datetime, timedelta

from sqlalchemy import Engine, delete, func, insert, select

from backend.db import (
    activities,
    contacts,
    create_db_engine,
    deals,
    init_db,
    organizations,
    utcnow,
)


def _shift_months(base: date, months_delta: int, day: int = 15) -> date:
    """Return a valid calendar date shifted by months_delta from base."""
    total_months = (base.year * 12 + (base.month - 1)) + months_delta
    year = total_months // 12
    month = (total_months % 12) + 1
    # Clamp day to valid range for the target month.
    if month == 12:
        next_month_first = date(year + 1, 1, 1)
    else:
        next_month_first = date(year, month + 1, 1)
    last_day = (next_month_first - timedelta(days=1)).day
    return date(year, month, min(day, last_day))


def _is_database_empty(engine: Engine) -> bool:
    with engine.connect() as conn:
        for table in (organizations, contacts, deals, activities):
            count = conn.execute(select(func.count()).select_from(table)).scalar_one()
            if count > 0:
                return False
    return True


def _insert_sample_data(engine: Engine) -> None:
    now = utcnow()
    today = date.today()

    with engine.begin() as conn:
        org_rows = [
            {
                "name": "Northwind Logistics",
                "website": "https://northwindlogistics.example.com",
                "industry": "Logistics",
                "notes": "Regional freight operator modernizing dispatch and warehouse tracking.",
                "created_at": now - timedelta(days=140),
                "updated_at": now - timedelta(days=3),
            },
            {
                "name": "Helios Manufacturing",
                "website": "https://heliosmfg.example.com",
                "industry": "Manufacturing",
                "notes": "Precision metal fabrication across three Midwest plants.",
                "created_at": now - timedelta(days=125),
                "updated_at": now - timedelta(days=5),
            },
            {
                "name": "Redwood Health Systems",
                "website": "https://redwoodhealth.example.com",
                "industry": "Healthcare",
                "notes": "Outpatient clinic group evaluating annual supply and scheduling contracts.",
                "created_at": now - timedelta(days=110),
                "updated_at": now - timedelta(days=2),
            },
            {
                "name": "Solstice Energy Group",
                "website": "https://solsticeenergy.example.com",
                "industry": "Clean Energy",
                "notes": "Commercial solar installer with strong Q2 expansion budget.",
                "created_at": now - timedelta(days=95),
                "updated_at": now - timedelta(days=1),
            },
            {
                "name": "Alder & Pine Retail",
                "website": "https://alderandpine.example.com",
                "industry": "Retail",
                "notes": "Multi-store home goods retailer upgrading point-of-sale and inventory ops.",
                "created_at": now - timedelta(days=80),
                "updated_at": now - timedelta(days=4),
            },
            {
                "name": "Vanguard Field Services",
                "website": "https://vanguardfield.example.com",
                "industry": "Field Services",
                "notes": "HVAC and commercial maintenance fleet across 140 technicians.",
                "created_at": now - timedelta(days=60),
                "updated_at": now - timedelta(days=2),
            },
        ]

        org_ids: dict[str, int] = {}
        for row in org_rows:
            res = conn.execute(insert(organizations).values(**row))
            org_ids[row["name"]] = int(res.inserted_primary_key[0])

        contact_rows = [
            {
                "name": "Hannah Lindqvist",
                "email": "hannah.lindqvist@northwindlogistics.example.com",
                "phone": "(312) 555-0142",
                "job_title": "VP of Operations",
                "organization_id": org_ids["Northwind Logistics"],
                "status": "customer",
                "created_at": now - timedelta(days=135),
                "updated_at": now - timedelta(days=2),
            },
            {
                "name": "Marcus Delgado",
                "email": "m.delgado@northwindlogistics.example.com",
                "phone": "(312) 555-0198",
                "job_title": "Fleet Procurement Manager",
                "organization_id": org_ids["Northwind Logistics"],
                "status": "qualified",
                "created_at": now - timedelta(days=70),
                "updated_at": now - timedelta(days=4),
            },
            {
                "name": "Claire Beaumont",
                "email": "c.beaumont@heliosmfg.example.com",
                "phone": "(414) 555-0117",
                "job_title": "Director of Supply Chain",
                "organization_id": org_ids["Helios Manufacturing"],
                "status": "customer",
                "created_at": now - timedelta(days=120),
                "updated_at": now - timedelta(days=5),
            },
            {
                "name": "David Okafor",
                "email": "d.okafor@heliosmfg.example.com",
                "phone": "(414) 555-0164",
                "job_title": "Plant Operations Lead",
                "organization_id": org_ids["Helios Manufacturing"],
                "status": "lead",
                "created_at": now - timedelta(days=25),
                "updated_at": now - timedelta(days=3),
            },
            {
                "name": "Dr. Priya Nair",
                "email": "priya.nair@redwoodhealth.example.com",
                "phone": "(503) 555-0183",
                "job_title": "Chief Operating Officer",
                "organization_id": org_ids["Redwood Health Systems"],
                "status": "qualified",
                "created_at": now - timedelta(days=90),
                "updated_at": now - timedelta(days=1),
            },
            {
                "name": "Owen Gallagher",
                "email": "o.gallagher@redwoodhealth.example.com",
                "phone": "(503) 555-0129",
                "job_title": "IT Systems Manager",
                "organization_id": org_ids["Redwood Health Systems"],
                "status": "lead",
                "created_at": now - timedelta(days=30),
                "updated_at": now - timedelta(days=6),
            },
            {
                "name": "Elena Rostova",
                "email": "elena@solsticeenergy.example.com",
                "phone": "(720) 555-0151",
                "job_title": "Head of Commercial Sales",
                "organization_id": org_ids["Solstice Energy Group"],
                "status": "customer",
                "created_at": now - timedelta(days=88),
                "updated_at": now - timedelta(days=1),
            },
            {
                "name": "Noah Whitaker",
                "email": "n.whitaker@solsticeenergy.example.com",
                "phone": "(720) 555-0177",
                "job_title": "Project Finance Lead",
                "organization_id": org_ids["Solstice Energy Group"],
                "status": "qualified",
                "created_at": now - timedelta(days=45),
                "updated_at": now - timedelta(days=2),
            },
            {
                "name": "Tessa Holloway",
                "email": "tessa@alderandpine.example.com",
                "phone": "(206) 555-0136",
                "job_title": "Merchandising Director",
                "organization_id": org_ids["Alder & Pine Retail"],
                "status": "customer",
                "created_at": now - timedelta(days=75),
                "updated_at": now - timedelta(days=4),
            },
            {
                "name": "Kenji Takahashi",
                "email": "kenji@alderandpine.example.com",
                "phone": "(206) 555-0190",
                "job_title": "Store Operations Manager",
                "organization_id": org_ids["Alder & Pine Retail"],
                "status": "lead",
                "created_at": now - timedelta(days=18),
                "updated_at": now - timedelta(days=2),
            },
            {
                "name": "Rachel Alvarez",
                "email": "ralvarez@vanguardfield.example.com",
                "phone": "(512) 555-0148",
                "job_title": "General Manager",
                "organization_id": org_ids["Vanguard Field Services"],
                "status": "qualified",
                "created_at": now - timedelta(days=52),
                "updated_at": now - timedelta(days=1),
            },
            {
                "name": "Samir Patel",
                "email": "spatel@vanguardfield.example.com",
                "phone": "(512) 555-0162",
                "job_title": "Dispatch Coordinator",
                "organization_id": org_ids["Vanguard Field Services"],
                "status": "lead",
                "created_at": now - timedelta(days=12),
                "updated_at": now - timedelta(days=1),
            },
        ]

        contact_ids: dict[str, int] = {}
        for row in contact_rows:
            res = conn.execute(insert(contacts).values(**row))
            contact_ids[row["name"]] = int(res.inserted_primary_key[0])

        deal_rows = [
            # New (3 open)
            {
                "name": "Vanguard Technician Mobile Rollout",
                "organization_id": org_ids["Vanguard Field Services"],
                "contact_id": contact_ids["Samir Patel"],
                "stage": "New",
                "value": 24000.0,
                "probability": 10,
                "close_date": today + timedelta(days=48),
                "position": 0,
                "created_at": now - timedelta(days=10),
                "updated_at": now - timedelta(days=2),
            },
            {
                "name": "Alder & Pine Seasonal Inventory Pilot",
                "organization_id": org_ids["Alder & Pine Retail"],
                "contact_id": contact_ids["Kenji Takahashi"],
                "stage": "New",
                "value": 18500.0,
                "probability": 10,
                "close_date": today + timedelta(days=55),
                "position": 1,
                "created_at": now - timedelta(days=8),
                "updated_at": now - timedelta(days=1),
            },
            {
                "name": "Helios Plant 3 Safety Sensors",
                "organization_id": org_ids["Helios Manufacturing"],
                "contact_id": contact_ids["David Okafor"],
                "stage": "New",
                "value": 31000.0,
                "probability": 10,
                "close_date": today + timedelta(days=62),
                "position": 2,
                "created_at": now - timedelta(days=5),
                "updated_at": now - timedelta(days=1),
            },
            # Qualified (3 open, 1 overdue)
            {
                "name": "Redwood Clinic Scheduling Upgrade",
                "organization_id": org_ids["Redwood Health Systems"],
                "contact_id": contact_ids["Dr. Priya Nair"],
                "stage": "Qualified",
                "value": 46000.0,
                "probability": 25,
                "close_date": today + timedelta(days=28),
                "position": 0,
                "created_at": now - timedelta(days=34),
                "updated_at": now - timedelta(days=2),
            },
            {
                "name": "Northwind Cold-Chain Telemetry",
                "organization_id": org_ids["Northwind Logistics"],
                "contact_id": contact_ids["Marcus Delgado"],
                "stage": "Qualified",
                "value": 38000.0,
                "probability": 25,
                "close_date": today - timedelta(days=4),  # Overdue
                "position": 1,
                "created_at": now - timedelta(days=42),
                "updated_at": now - timedelta(days=5),
            },
            {
                "name": "Solstice Inverter Maintenance Plan",
                "organization_id": org_ids["Solstice Energy Group"],
                "contact_id": contact_ids["Noah Whitaker"],
                "stage": "Qualified",
                "value": 29500.0,
                "probability": 25,
                "close_date": today + timedelta(days=36),
                "position": 2,
                "created_at": now - timedelta(days=20),
                "updated_at": now - timedelta(days=3),
            },
            # Proposal (3 open, 1 overdue)
            {
                "name": "Vanguard Annual Fleet Service Contract",
                "organization_id": org_ids["Vanguard Field Services"],
                "contact_id": contact_ids["Rachel Alvarez"],
                "stage": "Proposal",
                "value": 54000.0,
                "probability": 50,
                "close_date": today + timedelta(days=16),
                "position": 0,
                "created_at": now - timedelta(days=38),
                "updated_at": now - timedelta(days=1),
            },
            {
                "name": "Redwood Patient Intake Portal",
                "organization_id": org_ids["Redwood Health Systems"],
                "contact_id": contact_ids["Owen Gallagher"],
                "stage": "Proposal",
                "value": 42000.0,
                "probability": 50,
                "close_date": today - timedelta(days=7),  # Overdue
                "position": 1,
                "created_at": now - timedelta(days=48),
                "updated_at": now - timedelta(days=4),
            },
            {
                "name": "Helios Quality Audit Suite",
                "organization_id": org_ids["Helios Manufacturing"],
                "contact_id": contact_ids["Claire Beaumont"],
                "stage": "Proposal",
                "value": 35000.0,
                "probability": 50,
                "close_date": today + timedelta(days=22),
                "position": 2,
                "created_at": now - timedelta(days=29),
                "updated_at": now - timedelta(days=2),
            },
            # Negotiation (2 open, 1 overdue)
            {
                "name": "Northwind Midwest Hub Expansion",
                "organization_id": org_ids["Northwind Logistics"],
                "contact_id": contact_ids["Hannah Lindqvist"],
                "stage": "Negotiation",
                "value": 68000.0,
                "probability": 75,
                "close_date": today + timedelta(days=9),
                "position": 0,
                "created_at": now - timedelta(days=55),
                "updated_at": now - timedelta(hours=18),
            },
            {
                "name": "Solstice Commercial Grid Analytics",
                "organization_id": org_ids["Solstice Energy Group"],
                "contact_id": contact_ids["Elena Rostova"],
                "stage": "Negotiation",
                "value": 52500.0,
                "probability": 75,
                "close_date": today - timedelta(days=2),  # Overdue
                "position": 1,
                "created_at": now - timedelta(days=46),
                "updated_at": now - timedelta(days=1),
            },
            # Won (5 historical & current-month deals across past 6 months)
            {
                "name": "Northwind Core Dispatch License",
                "organization_id": org_ids["Northwind Logistics"],
                "contact_id": contact_ids["Hannah Lindqvist"],
                "stage": "Won",
                "value": 48000.0,
                "probability": 100,
                "close_date": _shift_months(today, -5, 18),
                "position": 0,
                "created_at": now - timedelta(days=160),
                "updated_at": now - timedelta(days=140),
            },
            {
                "name": "Helios ERP Connector",
                "organization_id": org_ids["Helios Manufacturing"],
                "contact_id": contact_ids["Claire Beaumont"],
                "stage": "Won",
                "value": 36000.0,
                "probability": 100,
                "close_date": _shift_months(today, -4, 12),
                "position": 1,
                "created_at": now - timedelta(days=135),
                "updated_at": now - timedelta(days=115),
            },
            {
                "name": "Alder & Pine POS Rollout",
                "organization_id": org_ids["Alder & Pine Retail"],
                "contact_id": contact_ids["Tessa Holloway"],
                "stage": "Won",
                "value": 41500.0,
                "probability": 100,
                "close_date": _shift_months(today, -2, 21),
                "position": 2,
                "created_at": now - timedelta(days=90),
                "updated_at": now - timedelta(days=62),
            },
            {
                "name": "Solstice Field Commissioning Kit",
                "organization_id": org_ids["Solstice Energy Group"],
                "contact_id": contact_ids["Elena Rostova"],
                "stage": "Won",
                "value": 55000.0,
                "probability": 100,
                "close_date": _shift_months(today, -1, 14),
                "position": 3,
                "created_at": now - timedelta(days=64),
                "updated_at": now - timedelta(days=30),
            },
            {
                "name": "Alder & Pine Warehouse Barcoding",
                "organization_id": org_ids["Alder & Pine Retail"],
                "contact_id": contact_ids["Tessa Holloway"],
                "stage": "Won",
                "value": 28500.0,
                "probability": 100,
                "close_date": max(date(today.year, today.month, 1), today - timedelta(days=3)),
                "position": 4,
                "created_at": now - timedelta(days=35),
                "updated_at": now - timedelta(days=3),
            },
            # Lost (2 recent deals)
            {
                "name": "Redwood Legacy Billing Migration",
                "organization_id": org_ids["Redwood Health Systems"],
                "contact_id": contact_ids["Owen Gallagher"],
                "stage": "Lost",
                "value": 33000.0,
                "probability": 0,
                "close_date": _shift_months(today, -3, 19),
                "position": 0,
                "created_at": now - timedelta(days=105),
                "updated_at": now - timedelta(days=84),
            },
            {
                "name": "Helios Custom Robotics Add-on",
                "organization_id": org_ids["Helios Manufacturing"],
                "contact_id": contact_ids["David Okafor"],
                "stage": "Lost",
                "value": 27000.0,
                "probability": 0,
                "close_date": _shift_months(today, -1, 24),
                "position": 1,
                "created_at": now - timedelta(days=58),
                "updated_at": now - timedelta(days=25),
            },
        ]

        deal_ids: dict[str, int] = {}
        for row in deal_rows:
            res = conn.execute(insert(deals).values(**row))
            deal_ids[row["name"]] = int(res.inserted_primary_key[0])

        activity_rows = [
            # Overdue follow-ups (3)
            {
                "type": "call",
                "description": "Reviewed redlines on commercial SLA with Elena; waiting on legal sign-off.",
                "occurred_at": now - timedelta(days=4, hours=2),
                "contact_id": contact_ids["Elena Rostova"],
                "deal_id": deal_ids["Solstice Commercial Grid Analytics"],
                "follow_up_date": today - timedelta(days=2),
                "follow_up_done": False,
            },
            {
                "type": "email",
                "description": "Sent revised Cold-Chain hardware pricing breakdown to Marcus.",
                "occurred_at": now - timedelta(days=6, hours=3),
                "contact_id": contact_ids["Marcus Delgado"],
                "deal_id": deal_ids["Northwind Cold-Chain Telemetry"],
                "follow_up_date": today - timedelta(days=3),
                "follow_up_done": False,
            },
            {
                "type": "call",
                "description": "Left voicemail with Owen regarding clinic security questionnaire.",
                "occurred_at": now - timedelta(days=5, hours=1),
                "contact_id": contact_ids["Owen Gallagher"],
                "deal_id": deal_ids["Redwood Patient Intake Portal"],
                "follow_up_date": today - timedelta(days=1),
                "follow_up_done": False,
            },
            # Upcoming follow-ups (4)
            {
                "type": "call",
                "description": "Walked Hannah through final Midwest Hub rollout milestones and payment schedule.",
                "occurred_at": now - timedelta(hours=16),
                "contact_id": contact_ids["Hannah Lindqvist"],
                "deal_id": deal_ids["Northwind Midwest Hub Expansion"],
                "follow_up_date": today,
                "follow_up_done": False,
            },
            {
                "type": "email",
                "description": "Shared annual fleet service proposal deck with Rachel for leadership review.",
                "occurred_at": now - timedelta(days=1, hours=4),
                "contact_id": contact_ids["Rachel Alvarez"],
                "deal_id": deal_ids["Vanguard Annual Fleet Service Contract"],
                "follow_up_date": today + timedelta(days=2),
                "follow_up_done": False,
            },
            {
                "type": "note",
                "description": "Dr. Nair requested two healthcare customer references before committee meeting.",
                "occurred_at": now - timedelta(days=2, hours=5),
                "contact_id": contact_ids["Dr. Priya Nair"],
                "deal_id": deal_ids["Redwood Clinic Scheduling Upgrade"],
                "follow_up_date": today + timedelta(days=4),
                "follow_up_done": False,
            },
            {
                "type": "email",
                "description": "Introduced onboarding timeline to Kenji for Q3 seasonal inventory pilot.",
                "occurred_at": now - timedelta(days=1, hours=9),
                "contact_id": contact_ids["Kenji Takahashi"],
                "deal_id": deal_ids["Alder & Pine Seasonal Inventory Pilot"],
                "follow_up_date": today + timedelta(days=6),
                "follow_up_done": False,
            },
            # Completed follow-ups (2)
            {
                "type": "call",
                "description": "Confirmed signed order form with Tessa for Warehouse Barcoding.",
                "occurred_at": now - timedelta(days=3, hours=3),
                "contact_id": contact_ids["Tessa Holloway"],
                "deal_id": deal_ids["Alder & Pine Warehouse Barcoding"],
                "follow_up_date": today - timedelta(days=2),
                "follow_up_done": True,
            },
            {
                "type": "email",
                "description": "Delivered quality audit sample reports to Claire ahead of plant review.",
                "occurred_at": now - timedelta(days=4, hours=6),
                "contact_id": contact_ids["Claire Beaumont"],
                "deal_id": deal_ids["Helios Quality Audit Suite"],
                "follow_up_date": today - timedelta(days=1),
                "follow_up_done": True,
            },
            # Automatic stage changes (6)
            {
                "type": "stage_change",
                "description": "Moved from Proposal to Negotiation",
                "occurred_at": now - timedelta(hours=18),
                "contact_id": contact_ids["Hannah Lindqvist"],
                "deal_id": deal_ids["Northwind Midwest Hub Expansion"],
                "follow_up_date": None,
                "follow_up_done": False,
            },
            {
                "type": "stage_change",
                "description": "Moved from Negotiation to Won",
                "occurred_at": now - timedelta(days=3, hours=1),
                "contact_id": contact_ids["Tessa Holloway"],
                "deal_id": deal_ids["Alder & Pine Warehouse Barcoding"],
                "follow_up_date": None,
                "follow_up_done": False,
            },
            {
                "type": "stage_change",
                "description": "Moved from Qualified to Proposal",
                "occurred_at": now - timedelta(days=2, hours=2),
                "contact_id": contact_ids["Rachel Alvarez"],
                "deal_id": deal_ids["Vanguard Annual Fleet Service Contract"],
                "follow_up_date": None,
                "follow_up_done": False,
            },
            {
                "type": "stage_change",
                "description": "Moved from Proposal to Negotiation",
                "occurred_at": now - timedelta(days=5, hours=4),
                "contact_id": contact_ids["Elena Rostova"],
                "deal_id": deal_ids["Solstice Commercial Grid Analytics"],
                "follow_up_date": None,
                "follow_up_done": False,
            },
            {
                "type": "stage_change",
                "description": "Moved from New to Qualified",
                "occurred_at": now - timedelta(days=7, hours=2),
                "contact_id": contact_ids["Dr. Priya Nair"],
                "deal_id": deal_ids["Redwood Clinic Scheduling Upgrade"],
                "follow_up_date": None,
                "follow_up_done": False,
            },
            {
                "type": "stage_change",
                "description": "Moved from Proposal to Lost",
                "occurred_at": now - timedelta(days=25),
                "contact_id": contact_ids["David Okafor"],
                "deal_id": deal_ids["Helios Custom Robotics Add-on"],
                "follow_up_date": None,
                "follow_up_done": False,
            },
            # General notes, calls, emails (7)
            {
                "type": "note",
                "description": "Discovery call went well; Samir wants offline tablet support for rural routes.",
                "occurred_at": now - timedelta(days=2, hours=8),
                "contact_id": contact_ids["Samir Patel"],
                "deal_id": deal_ids["Vanguard Technician Mobile Rollout"],
                "follow_up_date": None,
                "follow_up_done": False,
            },
            {
                "type": "call",
                "description": "Checked in with Noah on Q2 solar project financing approval window.",
                "occurred_at": now - timedelta(days=3, hours=7),
                "contact_id": contact_ids["Noah Whitaker"],
                "deal_id": deal_ids["Solstice Inverter Maintenance Plan"],
                "follow_up_date": None,
                "follow_up_done": False,
            },
            {
                "type": "note",
                "description": "David confirmed Plant 3 budget opens next quarter after line retooling.",
                "occurred_at": now - timedelta(days=4, hours=4),
                "contact_id": contact_ids["David Okafor"],
                "deal_id": deal_ids["Helios Plant 3 Safety Sensors"],
                "follow_up_date": None,
                "follow_up_done": False,
            },
            {
                "type": "email",
                "description": "Sent quarterly usage summary to Claire; team adoption is at 94 percent.",
                "occurred_at": now - timedelta(days=8, hours=2),
                "contact_id": contact_ids["Claire Beaumont"],
                "deal_id": deal_ids["Helios ERP Connector"],
                "follow_up_date": None,
                "follow_up_done": False,
            },
            {
                "type": "note",
                "description": "Tessa mentioned two new Pacific Northwest store openings in autumn.",
                "occurred_at": now - timedelta(days=9, hours=5),
                "contact_id": contact_ids["Tessa Holloway"],
                "deal_id": None,
                "follow_up_date": None,
                "follow_up_done": False,
            },
            {
                "type": "call",
                "description": "Kickoff review with Elena after Solstice Field Commissioning closed.",
                "occurred_at": now - timedelta(days=28),
                "contact_id": contact_ids["Elena Rostova"],
                "deal_id": deal_ids["Solstice Field Commissioning Kit"],
                "follow_up_date": None,
                "follow_up_done": False,
            },
            {
                "type": "email",
                "description": "Thanked Hannah for referring Marcus on the cold-chain expansion.",
                "occurred_at": now - timedelta(days=12),
                "contact_id": contact_ids["Hannah Lindqvist"],
                "deal_id": None,
                "follow_up_date": None,
                "follow_up_done": False,
            },
        ]

        for row in activity_rows:
            ts: datetime = row["occurred_at"]
            conn.execute(
                insert(activities).values(
                    **row,
                    created_at=ts,
                    updated_at=ts,
                )
            )


def seed_if_empty(engine: Engine) -> bool:
    """Seed the database if all CRM tables are empty. Returns True if seeded."""
    init_db(engine)
    if not _is_database_empty(engine):
        return False
    _insert_sample_data(engine)
    return True


def reset_and_seed(engine: Engine) -> None:
    """Clear all CRM tables and insert the initial sample dataset."""
    init_db(engine)
    with engine.begin() as conn:
        conn.execute(delete(activities))
        conn.execute(delete(deals))
        conn.execute(delete(contacts))
        conn.execute(delete(organizations))
    _insert_sample_data(engine)


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed the Accountable CRM database.")
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Clear existing records and restore the sample dataset.",
    )
    args = parser.parse_args()

    engine = create_db_engine()
    if args.reset:
        reset_and_seed(engine)
        print("Database reset and seeded with sample data.")
    else:
        seeded = seed_if_empty(engine)
        if seeded:
            print("Empty database seeded with sample data.")
        else:
            print("Database already contains data; skipped seeding.")


if __name__ == "__main__":
    main()
