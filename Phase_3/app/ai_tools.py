#!/usr/bin/env python3
"""
AI Agent, AI Photo Estimator, and Nearby Landscaper Finder for Landscaping AI Estimator.
Works seamlessly with both SQLite (--demo) and MariaDB (CS Launch).
"""

import base64
import os
import re
import secrets
from datetime import datetime

APP_DIR = os.path.dirname(os.path.abspath(__file__))
UPLOAD_DIR = os.path.join(APP_DIR, "uploads")

# Yard work catalog for structured AI estimation & UI chips
WORK_CATALOG = {
    "sod": {
        "label": "Sod & Lawn Installation",
        "per_sqft": 0.95,
        "flat": 250.0,
        "days": "1–3 days",
        "material_ratio": 0.52,
        "idea": "Prepare soil, grade low spots, install fresh turfgrass sod, and apply starter fertilizer.",
    },
    "patio": {
        "label": "Paver Patio / Walkway",
        "per_sqft": 1.15,
        "flat": 3800.0,
        "days": "3–6 days",
        "material_ratio": 0.48,
        "idea": "Excavate 6-inch base, compact crushed gravel, lay interlocking pavers, and seal with polymeric sand.",
    },
    "mulch": {
        "label": "Mulch & Flower Beds",
        "per_sqft": 0.32,
        "flat": 380.0,
        "days": "1–2 days",
        "material_ratio": 0.45,
        "idea": "Edge garden beds cleanly, install landscape fabric, plant hardy perennials, and top with 3-inch hardwood mulch.",
    },
    "tree": {
        "label": "Tree Trimming / Removal",
        "per_sqft": 0.08,
        "flat": 650.0,
        "days": "1–2 days",
        "material_ratio": 0.22,
        "idea": "Prune deadwood and overhanging limbs, shape canopy for sunlight, and grind any remaining stumps.",
    },
    "irrigation": {
        "label": "Sprinkler / Drip Irrigation",
        "per_sqft": 0.22,
        "flat": 1950.0,
        "days": "2–3 days",
        "material_ratio": 0.50,
        "idea": "Install zoned rotary heads and drip lines with a weather-smart controller for water efficiency.",
    },
    "wall": {
        "label": "Retaining Wall / Fence",
        "per_sqft": 0.42,
        "flat": 3100.0,
        "days": "3–5 days",
        "material_ratio": 0.50,
        "idea": "Build a reinforced retaining wall or privacy fence with perforated drain pipe and gravel backfill.",
    },
    "xeriscape": {
        "label": "Xeriscaping / Rock Garden",
        "per_sqft": 1.10,
        "flat": 450.0,
        "days": "2–4 days",
        "material_ratio": 0.55,
        "idea": "Design a drought-tolerant layout with river rock borders, ornamental grasses, and native plants.",
    },
    "lighting": {
        "label": "Landscape Lighting",
        "per_sqft": 0.06,
        "flat": 1650.0,
        "days": "1–2 days",
        "material_ratio": 0.52,
        "idea": "Wire low-voltage warm LED path lights, uplights on specimen trees, and a dusk-to-dawn transformer.",
    },
    "drainage": {
        "label": "Drainage & Grading",
        "per_sqft": 0.24,
        "flat": 1850.0,
        "days": "2–3 days",
        "material_ratio": 0.40,
        "idea": "Regrade slope away from foundation and install a French drain system with catch basins.",
    },
    "maintenance": {
        "label": "Lawn Mowing & Cleanup",
        "per_sqft": 0.04,
        "flat": 220.0,
        "days": "Same day",
        "material_ratio": 0.18,
        "idea": "Full mow, string trimming, bed weeding, leaf blowing, and crisp walkway edging.",
    },
}

KEYWORD_TO_WORK = [
    (("sod", "lawn", "grass", "turf", "overseed", "seed", "aerat"), "sod"),
    (("patio", "paver", "walkway", "hardscape", "fire pit", "flagstone", "stone", "pergola"), "patio"),
    (("mulch", "flower", "bed", "plant", "shrub", "garden", "hedge"), "mulch"),
    (("tree", "prune", "trim", "stump", "branch", "oak", "maple", "pine"), "tree"),
    (("irrigation", "sprinkler", "drip", "valve"), "irrigation"),
    (("fence", "retaining", "wall", "slope"), "wall"),
    (("xeriscap", "drought", "rock", "gravel", "native"), "xeriscape"),
    (("light", "lighting", "led"), "lighting"),
    (("drain", "flood", "grading", "regrade", "pool"), "drainage"),
    (("mow", "weekly", "cleanup", "clean-up", "leaf", "weed"), "maintenance"),
]

# Regional & specialty directory enrichment mapped onto real CONTRACTOR IDs / names
CONTRACTOR_REGION_HINTS = {
    "757": ("Hampton Roads, VA", ["Virginia Beach", "Norfolk", "Chesapeake", "Hampton", "Suffolk", "Newport News"], 2.8),
    "540": ("New River Valley, VA", ["Blacksburg", "Christiansburg", "Roanoke", "Radford"], 3.5),
    "555": ("Springfield Metro", ["Springfield", "Shelbyville", "Capital City"], 4.2),
}

SPECIALTY_KEYWORDS = [
    (("hardscape", "patio", "stone", "paver"), ["Paver Patios", "Walkways", "Retaining Walls"], "patio"),
    (("turf", "sod", "lawn", "mow", "eco", "cuts"), ["Sod Installation", "Lawn Care", "Aeration"], "sod"),
    (("tree", "branch", "evergreen"), ["Tree Trimming", "Stump Removal", "Pruning"], "tree"),
    (("irrigation", "drain", "grading", "summit"), ["Sprinkler Systems", "French Drains", "Grading"], "irrigation"),
    (("light", "brightpath", "oasis"), ["Landscape Lighting", "Full Yard Design"], "lighting"),
    (("native", "garden", "coastal", "greenery", "blossom", "fernwood", "rooted"), ["Flower Beds", "Mulching", "Native Plants"], "mulch"),
]


def detect_work_types(description, selected_types=None):
    """Combines explicit UI selections with keyword detection from user text."""
    found = []
    for t in (selected_types or []):
        if t in WORK_CATALOG and t not in found:
            found.append(t)
    text = (description or "").lower()
    for words, key in KEYWORD_TO_WORK:
        if any(w in text for w in words) and key not in found:
            found.append(key)
    return found


def analyze_image_and_estimate(description, sqft, work_types=None, image_metrics=None):
    """
    Computes an itemized AI price estimate combining:
    - Selected/detected yard work types
    - Property / project area (sqft)
    - Visual metrics extracted from the captured/uploaded photo
    """
    sqft = max(200, min(int(sqft or 5000), 250000))
    metrics = image_metrics or {}
    green_pct = float(metrics.get("green_pct", 35.0))
    soil_pct = float(metrics.get("soil_pct", 25.0))
    stone_pct = float(metrics.get("stone_pct", 15.0))
    shade_pct = float(metrics.get("shade_pct", 15.0))
    has_photo = bool(metrics.get("has_photo"))

    chosen = detect_work_types(description, work_types)

    # If user took a photo without picking work types, infer likely needs from visual signals
    inferred_from_photo = False
    if not chosen and has_photo:
        inferred_from_photo = True
        if soil_pct >= 28:
            chosen.append("sod")
            chosen.append("mulch")
        if stone_pct >= 26:
            chosen.append("patio")
        if shade_pct >= 28:
            chosen.append("tree")
        if not chosen:
            chosen = ["mulch", "maintenance"]
    elif not chosen:
        chosen = ["mulch", "maintenance"]

    total = 0.0
    materials_total = 0.0
    labor_total = 0.0
    ideas = []
    max_days = "1–3 days"

    # Scale effective work footprint reasonably so a 15,000 sqft lot doesn't assume 15,000 sqft of patio pavers
    for key in chosen:
        cfg = WORK_CATALOG[key]
        effective_sqft = sqft
        if key in ("patio", "mulch", "wall") and sqft > 4000:
            effective_sqft = 1200 + (sqft - 4000) * 0.25
        item_price = cfg["per_sqft"] * effective_sqft + cfg["flat"]
        total += item_price
        mat = item_price * cfg["material_ratio"]
        materials_total += mat
        labor_total += (item_price - mat) * 0.78
        ideas.append(cfg["idea"])
        max_days = cfg["days"]

    # Photo-based complexity & condition adjustments
    photo_notes = []
    condition_multiplier = 1.0
    if has_photo:
        if soil_pct >= 28 and ("sod" in chosen or "mulch" in chosen):
            condition_multiplier += 0.10
            photo_notes.append(f"~{soil_pct:.0f}% bare soil/dry patches detected — added topsoil prep & grading")
        if stone_pct >= 24 and "patio" in chosen:
            condition_multiplier += 0.08
            photo_notes.append(f"~{stone_pct:.0f}% existing stone/concrete detected — accounted for surface prep")
        if shade_pct >= 26:
            if "tree" in chosen:
                condition_multiplier += 0.08
            photo_notes.append(f"~{shade_pct:.0f}% dense canopy/shade detected — factored shade-tolerant species & pruning")
        if green_pct >= 45 and not photo_notes:
            photo_notes.append(f"~{green_pct:.0f}% healthy green turf detected — minimal demolition needed")
        if not photo_notes:
            photo_notes.append(f"Photo analyzed ({green_pct:.0f}% greenery, {soil_pct:.0f}% soil/beds, {stone_pct:.0f}% hardscape)")
    else:
        photo_notes.append("Text & lot-size estimate (upload or snap a photo for visual condition calibration)")

    if inferred_from_photo:
        ideas.insert(0, "Based on your yard photo analysis, we recommend refreshing bare/bed areas and turf.")

    total = round(max(total * condition_multiplier, 175.0), 2)
    materials_total = round(materials_total * condition_multiplier, 2)
    labor_total = round(labor_total * condition_multiplier, 2)
    prep_total = round(max(total - materials_total - labor_total, 0.0), 2)

    return {
        "estimated_price": total,
        "price_low": round(total * 0.88, 2),
        "price_high": round(total * 1.16, 2),
        "work_types": chosen,
        "work_labels": [WORK_CATALOG[k]["label"] for k in chosen],
        "sqft": sqft,
        "timeline": max_days,
        "breakdown": {
            "materials": materials_total,
            "labor": labor_total,
            "prep_and_equipment": prep_total,
        },
        "photo_analysis": {
            "has_photo": has_photo,
            "green_pct": round(green_pct, 1),
            "soil_pct": round(soil_pct, 1),
            "stone_pct": round(stone_pct, 1),
            "shade_pct": round(shade_pct, 1),
            "notes": " · ".join(photo_notes),
        },
        "ideas_generated": " ".join(ideas),
    }


def save_uploaded_photo(photo_data_url):
    """
    Saves a base64 data URL (data:image/jpeg;base64,...) into Phase_3/app/uploads/
    and returns (file_type, '/uploads/<filename>') so PHOTO.file_url fits in VARCHAR(255).
    """
    if not photo_data_url or not isinstance(photo_data_url, str):
        return None, None
    m = re.match(r"^data:(image/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$", photo_data_url.strip())
    if not m:
        return None, None
    mime = m.group(1).lower()
    ext = "png" if "png" in mime else ("webp" if "webp" in mime else "jpg")
    if mime == "image/jpg":
        mime = "image/jpeg"
    raw = base64.b64decode(m.group(2))
    if len(raw) > 4_500_000:
        raise ValueError("Photo is too large (max 4.5 MB).")
    os.makedirs(UPLOAD_DIR, exist_ok=True)
    fname = f"yard_{datetime.now().strftime('%Y%m%d_%H%M%S')}_{secrets.token_hex(4)}.{ext}"
    fpath = os.path.join(UPLOAD_DIR, fname)
    with open(fpath, "wb") as f:
        f.write(raw)
    return mime, f"/uploads/{fname}"


def infer_contractor_meta(row):
    """Derives region, cities, base distance, and specialties from a CONTRACTOR row."""
    phone = str(row.get("phone_number") or "")
    prefix = phone.split("-")[0] if "-" in phone else ""
    region, cities, base_dist = CONTRACTOR_REGION_HINTS.get(
        prefix, ("Virginia Statewide", ["Virginia Beach", "Norfolk", "Blacksburg", "Springfield"], 6.5)
    )
    name_lc = (row.get("business_name") or "").lower()
    specialties = []
    tags = []
    for words, specs, tag in SPECIALTY_KEYWORDS:
        if any(w in name_lc for w in words):
            for s in specs:
                if s not in specialties:
                    specialties.append(s)
            tags.append(tag)
    if not specialties:
        specialties = ["Full-Service Landscaping", "Lawn Care", "Mulching"]
        tags = ["sod", "mulch", "maintenance"]

    # Deterministic spread so each contractor has a realistic local city & distance
    cid = int(row.get("contractor_id") or 1)
    primary_city = cities[cid % len(cities)]
    dist = round(base_dist + (cid % 7) * 0.9, 1)
    return {
        "region": region,
        "primary_city": primary_city,
        "cities": cities,
        "base_distance": dist,
        "specialties": specialties[:3],
        "tags": tags,
    }


def find_nearby_landscapers(conn, location="", work_type="", description="", limit=8):
    """
    Queries the real CONTRACTOR table (joined with quote/job counts) and ranks contractors
    by location match, specialty/yard-work match, and completed job track record.
    """
    rows = conn.execute("""
        SELECT k.contractor_id, k.business_name, k.contact_name, k.email, k.phone_number,
               (SELECT COUNT(*) FROM CONTRACTOR_QUOTE q WHERE q.contractor_id = k.contractor_id) AS total_quotes,
               (SELECT COUNT(*) FROM CONTRACTOR_QUOTE q WHERE q.contractor_id = k.contractor_id AND q.status = 'Accepted') AS accepted_quotes,
               (SELECT COUNT(*) FROM JOB j WHERE j.contractor_id = k.contractor_id AND j.status = 'Completed') AS completed_jobs,
               (SELECT ROUND(AVG(q.final_price), 2) FROM CONTRACTOR_QUOTE q WHERE q.contractor_id = k.contractor_id) AS avg_quote
        FROM CONTRACTOR k
        ORDER BY k.contractor_id ASC
    """).fetchall()

    loc_text = (location or "").strip().lower()
    wanted_tags = detect_work_types(f"{work_type} {description}")
    if work_type and work_type in WORK_CATALOG and work_type not in wanted_tags:
        wanted_tags.append(work_type)

    results = []
    for raw in rows:
        r = dict(raw)
        meta = infer_contractor_meta(r)
        score = 50
        reasons = []
        dist = meta["base_distance"]

        # Location scoring
        if loc_text:
            city_hit = any(c.lower() in loc_text or loc_text in c.lower() for c in meta["cities"])
            region_hit = (
                ("virginia" in loc_text or "va" in loc_text or "234" in loc_text or "235" in loc_text or "757" in loc_text)
                and "Hampton Roads" in meta["region"]
            ) or (
                ("blacksburg" in loc_text or "2406" in loc_text or "roanoke" in loc_text)
                and "Hampton Roads" in meta["region"]
            ) or (
                ("springfield" in loc_text or "shelbyville" in loc_text or "capital" in loc_text)
                and "Springfield" in meta["region"]
            )
            if city_hit:
                score += 35
                dist = round(1.2 + (int(r["contractor_id"]) % 4) * 0.8, 1)
                reasons.append(f"Serves {meta['primary_city']}")
            elif region_hit:
                score += 22
                dist = round(4.5 + (int(r["contractor_id"]) % 5) * 1.4, 1)
                reasons.append(f"Regional coverage ({meta['region']})")
            else:
                dist = round(8.5 + (int(r["contractor_id"]) % 8) * 1.7, 1)
        else:
            reasons.append(f"Based in {meta['primary_city']} ({meta['region']})")

        # Specialty scoring
        tag_overlap = [t for t in wanted_tags if t in meta["tags"]]
        if tag_overlap:
            score += 25
            reasons.append("Matches " + ", ".join(WORK_CATALOG[t]["label"] for t in tag_overlap[:2]))

        completed = int(r["completed_jobs"] or 0)
        accepted = int(r["accepted_quotes"] or 0)
        score += min(completed * 3 + accepted * 2, 15)

        results.append({
            "contractor_id": r["contractor_id"],
            "business_name": r["business_name"],
            "contact_name": r["contact_name"],
            "email": r["email"],
            "phone_number": r["phone_number"],
            "service_area": f"{meta['primary_city']} · {meta['region']}",
            "distance_miles": dist,
            "specialties": meta["specialties"],
            "completed_jobs": completed,
            "accepted_quotes": accepted,
            "total_quotes": int(r["total_quotes"] or 0),
            "avg_quote": float(r["avg_quote"]) if r["avg_quote"] is not None else None,
            "rating": round(min(4.9, 4.4 + (completed * 0.08) + (accepted * 0.05)), 1),
            "match_score": min(99, score),
            "match_reason": " · ".join(reasons) if reasons else f"{meta['region']} specialist",
        })

    results.sort(key=lambda x: (-x["match_score"], x["distance_miles"], -x["completed_jobs"]))
    return results[:limit]


def ai_chat_reply(conn, role, uid, message, context=None):
    """
    Conversational AI Agent ("Sandy AI") backed by live database queries and estimator logic.
    Supports: price estimation, photo estimator guidance, nearby landscaper search,
    subscription plans, and logged-in account status summaries.
    """
    msg = (message or "").strip()
    low = msg.lower()
    ctx = context or {}
    actions = []

    if not msg:
        return {
            "reply": "Hi! I'm **Sandy AI**, your Landscaping AI Estimator assistant. You can ask me to estimate yard work, analyze a yard photo, find nearby landscapers, or check your project status.",
            "actions": [
                {"label": "📸 Open Photo Estimator", "action": "open_photo_estimator"},
                {"label": "📍 Find Nearby Landscapers", "action": "open_nearby_finder"},
            ],
        }

    # Extract any square footage mentioned in chat (e.g. "5000 sq ft", "600 sqft", "1200sf")
    sqft_match = re.search(r"(\d[\d,]{1,6})\s*(?:sq\s*\.?\s*ft|sqft|square\s*feet|sf)\b", low)
    sqft = int(sqft_match.group(1).replace(",", "")) if sqft_match else int(ctx.get("sqft") or 5000)

    # 1. Nearby landscaper intent
    if any(k in low for k in ("near", "nearby", "landscaper", "contractor", "find pro", "who can", "local", "company", "companies")):
        loc_match = re.search(r"\b(?:in|near|around|for)\s+([a-zA-Z\s,]{3,35})$", msg.strip())
        location = loc_match.group(1).strip() if loc_match else (ctx.get("location") or "")
        pros = find_nearby_landscapers(conn, location=location, description=msg, limit=4)
        lines = [f"Here are the top nearby landscapers from our verified database" + (f" near **{location}**" if location else "") + ":"]
        for p in pros:
            lines.append(
                f"• **{p['business_name']}** ({p['distance_miles']} mi · ★ {p['rating']}) — {', '.join(p['specialties'])} · 📞 {p['phone_number']}"
            )
        actions.append({"label": "📍 View All Nearby Landscapers", "action": "open_nearby_finder", "location": location})
        actions.append({"label": "📸 Estimate With a Photo", "action": "open_photo_estimator"})
        return {"reply": "\n".join(lines), "contractors": pros, "actions": actions}

    # 2. Account / status intent (when logged in)
    if any(k in low for k in ("my status", "my project", "my request", "my quote", "my invoice", "my balance", "how much do i owe")):
        if role == "customer" and uid:
            reqs = conn.execute("SELECT COUNT(*) AS n FROM PROJECT_REQUEST WHERE customer_id = ?", (uid,)).fetchone()["n"]
            pending_q = conn.execute("""SELECT COUNT(*) AS n FROM CONTRACTOR_QUOTE q
                                          JOIN AI_ESTIMATE e ON e.ai_id = q.ai_id
                                          JOIN PROJECT_REQUEST r ON r.request_id = e.request_id
                                          WHERE r.customer_id = ? AND q.status = 'Pending'""", (uid,)).fetchone()["n"]
            unpaid = conn.execute("""SELECT COUNT(*) AS n FROM INVOICE i
                                       JOIN JOB j ON j.job_id = i.job_id
                                       JOIN CONTRACTOR_QUOTE q ON q.quote_id = j.quote_id
                                       JOIN AI_ESTIMATE e ON e.ai_id = q.ai_id
                                       JOIN PROJECT_REQUEST r ON r.request_id = e.request_id
                                       WHERE r.customer_id = ? AND i.status <> 'Paid'""", (uid,)).fetchone()["n"]
            return {
                "reply": f"You currently have **{reqs} project request(s)**, **{pending_q} pending contractor quote(s)** waiting for review, and **{unpaid} open invoice(s)**.",
                "actions": [
                    {"label": "📋 View Requests & Quotes", "action": "go_tab", "tab": "requests"},
                    {"label": "💳 View Billing", "action": "go_tab", "tab": "billing"},
                ],
            }
        elif role == "contractor" and uid:
            open_r = conn.execute("SELECT COUNT(*) AS n FROM PROJECT_REQUEST WHERE status = 'Pending'").fetchone()["n"]
            jobs = conn.execute("SELECT COUNT(*) AS n FROM JOB WHERE contractor_id = ? AND status <> 'Completed'", (uid,)).fetchone()["n"]
            return {
                "reply": f"There are **{open_r} open project request(s)** ready for quotes, and you have **{jobs} active job(s)**.",
                "actions": [
                    {"label": "📥 Browse Open Requests", "action": "go_tab", "tab": "open"},
                    {"label": "🔨 My Jobs", "action": "go_tab", "tab": "jobs"},
                ],
            }
        else:
            return {
                "reply": "Log in as a **Customer** or **Contractor** (or sign up on the login screen) so I can check your personal requests, quotes, and invoices.",
                "actions": [{"label": "📸 Try Photo Estimator", "action": "open_photo_estimator"}],
            }

    # 3. Photo estimator intent
    if any(k in low for k in ("photo", "picture", "camera", "image", "upload", "snap")):
        return {
            "reply": "You can snap a photo with your camera or upload a picture of your yard! Our **AI Photo Estimator** inspects lawn coverage, bare soil, hardscape/stone, and shade to calculate an itemized price estimate and match you with nearby landscapers.",
            "actions": [
                {"label": "📸 Launch AI Photo Estimator", "action": "open_photo_estimator"},
                {"label": "📍 Find Nearby Landscapers", "action": "open_nearby_finder"},
            ],
        }

    # 4. Pricing / Estimate intent
    detected_work = detect_work_types(msg)
    if detected_work or any(k in low for k in ("cost", "price", "estimate", "how much", "quote", "budget")):
        est = analyze_image_and_estimate(msg, sqft, work_types=detected_work)
        pros = find_nearby_landscapers(conn, location=ctx.get("location") or "", description=msg, limit=2)
        reply = (
            f"For **{', '.join(est['work_labels'])}** on a ~**{est['sqft']:,} sq ft** yard:\n"
            f"• **Estimated Cost:** **${est['estimated_price']:,.2f}** (typical range ${est['price_low']:,.2f} – ${est['price_high']:,.2f})\n"
            f"• **Breakdown:** Materials ${est['breakdown']['materials']:,.2f} · Labor ${est['breakdown']['labor']:,.2f} · Prep/Equip ${est['breakdown']['prep_and_equipment']:,.2f}\n"
            f"• **Timeline:** {est['timeline']}\n"
            f"• **AI Plan:** {est['ideas_generated']}"
        )
        if pros:
            reply += f"\n\nTop matching nearby pros: **{pros[0]['business_name']}** ({pros[0]['phone_number']})"
            if len(pros) > 1:
                reply += f" and **{pros[1]['business_name']}** ({pros[1]['phone_number']})"
        return {
            "reply": reply,
            "estimate": est,
            "contractors": pros,
            "actions": [
                {"label": "📸 Refine with Yard Photo", "action": "open_photo_estimator"},
                {"label": "📍 Compare Nearby Landscapers", "action": "open_nearby_finder"},
            ],
        }

    # 5. Plans / Pricing tiers intent
    if any(k in low for k in ("plan", "subscription", "tier", "membership")):
        plans = [dict(r) for r in conn.execute("SELECT plan_name, price, tier FROM SUBSCRIPTION_PLAN ORDER BY plan_id").fetchall()]
        plan_lines = [f"• **{p['plan_name']}** ({p['tier']}): **${float(p['price']):.2f}/mo**" for p in plans]
        return {
            "reply": "Here are our current subscription plans:\n" + "\n".join(plan_lines),
            "actions": [{"label": "📸 Try Photo Estimator", "action": "open_photo_estimator"}],
        }

    # 6. Default helpful AI response
    return {
        "reply": (
            "I'm **Sandy AI**, your landscaping assistant! Here is what I can help you with right now:\n"
            "• **📸 AI Photo Estimator:** Snap or upload a yard photo to get an instant itemized price estimate.\n"
            "• **📍 Nearby Landscapers:** Find top-rated local pros matched to your city and yard project.\n"
            "• **💰 Instant Cost Quotes:** Ask something like *\"Estimate a paver patio for 5000 sq ft\"* or *\"How much is sod installation?\"*"
        ),
        "actions": [
            {"label": "📸 Take/Upload Yard Photo", "action": "open_photo_estimator"},
            {"label": "📍 Find Nearby Landscapers", "action": "open_nearby_finder"},
        ],
    }

