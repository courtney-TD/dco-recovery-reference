"""Exercise the real Worker UI with an isolated development database."""
import os
from datetime import datetime, timedelta
import secrets
import subprocess
import time
import tempfile
from pathlib import Path
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = Path(os.environ.get("DCO_SCREENSHOTS", ROOT / "dist" / "screenshots"))
OUTPUT.mkdir(parents=True, exist_ok=True)
PORT = os.environ.get("DCO_BROWSER_PORT", "4174")
ORIGIN = f"http://localhost:{PORT}"


def exercise(browser, code, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
    page.set_default_timeout(6500)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def button(name, scope=page):
        return scope.get_by_role("button", name=name, exact=True)

    def heading(name):
        expect(page.get_by_role("heading", name=name, exact=True)).to_be_visible()

    def nav(name):
        if name in {"Missions", "Protocols"}:
            name = "Command Centre"
        if name == "Playtest guide":
            page.locator('[data-core="testControls"]').click()
            button("Open playtest guide").click()
            return
        page.get_by_role("navigation").locator(f'[data-core="page"][data-value="{name}"]').click()

    def act(action, scope=page, name=None):
        form = scope.locator(f'form[data-core-form="{action}"]:visible')
        if name:
            form = form.filter(has=page.get_by_role("button", name=name, exact=True))
        if not form.count():
            form = page.locator(f'dialog form[data-core-form="{action}"]:visible')
        submitted = form.element_handle()
        with page.expect_response(lambda response: response.request.method == "POST" and "/api/core/" in response.url) as pending:
            target = button(name, form) if name else form.locator('button[type="submit"]').first
            target.click()
        response = pending.value
        assert response.ok, (action, response.status, response.text())
        page.wait_for_function("form => !form.isConnected", arg=submitted)
        expect(page.locator("main [role=status]")).to_be_visible()

    def open_detail(summary, scope=page):
        if summary == "Pause operation" and not button(summary, scope).count():
            button("Manage operation").click()
        if summary in {"REASSIGN", "RECON", "COUNTER", "DIVERT", "REDEPLOY", "DECOY", "TRACE"}:
            scope.locator(f'[data-core="protocolInspect"][data-value="{summary}"]').first.click()
            return
        target = scope.locator("summary:visible").get_by_text(summary, exact=True)
        if target.count():
            if not target.first.evaluate("el => el.closest('details').open"):
                target.first.click()
        else:
            button(summary, scope).click()

    def role(name):
        while page.locator('dialog[open]').count():
            page.keyboard.press('Escape')
        page.locator('[data-core="testControls"]').click()
        page.get_by_role("dialog", name="Rehearsal controls").get_by_role("button", name=name, exact=True).click()
        expect(page.locator(".brand-meta")).to_contain_text(name)

    def inbox_item(text):
        page.locator(".inbox-list button").filter(has_text=text).first.click()

    def capture(name):
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        main = page.locator("main")
        assert main.evaluate("element => element.scrollWidth <= element.clientWidth + 1")
        page.screenshot(path=OUTPUT / f"{width}-{name}.png")

    page.goto(ORIGIN)
    heading("Personnel identification")
    capture("identification")
    page.get_by_label("Agent identification").fill("MISSION-CONTROL")
    page.get_by_label("Personal access code").fill(code)
    button("Authorise access").click()
    workspace = page.get_by_role("group", name="Directorate sections")
    if workspace.count():
        workspace.get_by_role("button").first.click()
    button("Open private playtest").click()
    heading("Operation")
    capture("playtest")
    nav("Help & Protocols")
    capture("field-guide")
    page.locator('[data-core="protocolReference"]').first.click()
    capture("protocol-reference")
    page.keyboard.press("Escape")
    nav("Preferences")
    capture("preferences-preparation")
    nav("Command Centre")
    button("Join operation", page.locator("main")).click()
    capture("enrolment-dialog")
    expect(page.get_by_role("navigation").get_by_role("button", name="Missions", exact=True)).to_have_count(0)
    page.get_by_text("I agree to participate and respect other operatives’ choices").click()
    act("enrol", name="Join operation")
    button("Choose preferences", page.locator("main")).click()
    capture("starting-protocol-ranking")
    for protocol in ["RECON", "COUNTER", "TRACE"]:
        page.locator(f'form[data-core-form="preference"] [data-rank-name="{protocol}"]').click()
    act("preference", name="Save preferences")
    nav("Playtest guide")
    act("prepareTestRoster", name="Enrol four test operatives")
    button("Open Test Mission Control").click()
    heading("Mission Control")
    nav("Mission review")
    capture("catalogue-preparation")
    button("Manage catalogue").click()
    page.locator('form[data-core-form="importRelease"] input[name="confirm"]').fill("IMPORT v3.2")
    act("importRelease", name="Replace catalogue")
    button("Approve catalogue").click()
    page.locator('form[data-core-form="approveRelease"] input[name="confirm"]').fill("APPROVE v3.2")
    act("approveRelease", name="Approve catalogue")
    nav("Mission Control")
    open_detail("Validate operation")
    act("validate", name="Validate operation")
    open_detail("Authorise test operation")
    act("authorise", name="Authorise test operation")
    capture("mission-control")
    nav("Personnel")
    capture("admin-roster")
    nav("Mission review")
    capture("admin-catalogue")
    nav("Configuration")
    capture("admin-configuration")
    nav("Delivery health")
    capture("admin-system")
    nav("Archive")
    capture("admin-archive")
    nav("Operation directory")
    capture("admin-operations")
    nav("Transmission management")
    heading("Transmissions")
    button("Create transmission").click()
    capture("admin-compose")
    page.locator('form[data-core-form="saveCorrespondence"] input[name="title"]').fill("Synthetic browser correspondence")
    page.locator('form[data-core-form="saveCorrespondence"] textarea[name="body"]').fill("Synthetic private receipt test. No real participant is contacted.")
    page.locator('form[data-core-form="saveCorrespondence"]').get_by_label("ALDER", exact=True).check()
    page.locator('form[data-core-form="saveCorrespondence"]').get_by_label("Require acknowledgement", exact=True).check()
    act("saveCorrespondence", name="Save draft")
    page.locator("#core-transmission-register tr").filter(has_text="Synthetic browser correspondence").get_by_role("button", name="Inspect").click()
    page.locator('dialog form[data-core-form="sendCorrespondence"] input[name="confirm"]').fill("ISSUE")
    act("sendCorrespondence", name="Issue correspondence")
    capture("transmission-management")
    for tab, name in [("Sequences", "admin-sequences"), ("Media", "admin-media"), ("Delivery log", "admin-delivery-log")]:
        page.locator(f'[data-core="transmissionTab"][data-value="{tab}"]').click()
        capture(name)
    page.locator('[data-core="transmissionTab"][data-value="Register"]').click()
    media_folder = os.environ.get("DCO_MEDIA_DIR")
    if media_folder:
        page.locator('[data-core="transmissionTab"][data-value="Media"]').click()
        button("Upload media").click()
        page.locator('form[data-core-form="uploadCoreMedia"] select[name="reference"]').select_option("A06")
        page.locator('input[name="mediaFile"]').set_input_files(str(Path(media_folder) / "A06 — Final verification.mp3"))
        act("uploadCoreMedia", name="Upload file")
        page.locator("#core-media-list tr").filter(has_text="A06 — Final verification.mp3").get_by_role("button", name="Inspect").click()
        act("associateMedia", name="Associate verified media")
    role("ALDER")
    nav("Transmissions")
    page.locator('[data-core="filter"][data-value="Messages"]').click()
    inbox_item("Synthetic browser correspondence")
    expect(page.locator(".inbox-reader [data-reading-status]")).to_have_text("Read")
    act("ack", name="Acknowledge")
    expect(page.get_by_text("Acknowledged", exact=False)).to_be_visible()
    role("Test Mission Control")
    nav("Mission Control")
    open_detail("Manage operation")
    closing = page.get_by_label("New closing date (SAT)")
    date = datetime.fromisoformat(closing.input_value()) + timedelta(days=1)
    closing.fill(date.isoformat(timespec="minutes"))
    page.get_by_label("Reason for extension").fill("Synthetic schedule change")
    act("extend", name="Confirm extension")
    open_detail("Pause operation")
    act("pause", name="Pause operation")
    role("ALDER")
    heading("Operation")
    expect(page.locator(".brand-meta")).to_contain_text("PAUSED")
    role("Test Mission Control")
    open_detail("Resume operation")
    act("resume", name="Resume operation")

    role("ALDER")
    heading("Operation")
    expect(button("Report completion", page.locator(".page-header"))).to_be_enabled()
    capture("command-centre")
    nav("Preferences")
    capture("preferences-active")
    nav("Personnel")
    capture("operative-personnel")
    nav("Archive")
    capture("archive-empty-or-initial")
    nav("Command Centre")
    nav("Operation directory")
    expect(page.get_by_role("navigation").get_by_role("button", name="Operation", exact=True)).to_be_visible()
    nav("Command Centre")
    expect(page.locator(".latest-transmission-row").first).to_be_visible()
    page.locator(".latest-transmission-row").first.click()
    expect(page.locator(".inbox-reader")).to_be_visible()
    nav("Command Centre")
    heading("Operation")
    expect(page.locator(".v3-mission")).to_have_count(6)
    capture("missions")
    page.locator(".v3-mission-open").first.click()
    capture("mission-details")
    page.keyboard.press("Escape")
    mission = page.locator(".v3-mission").first
    open_detail("Report", mission)
    page.get_by_role("dialog").get_by_label("BIRCH", exact=True).first.check()
    if page.locator('dialog input[name="witness2"]').count():
        page.get_by_role("dialog").get_by_label("CEDAR", exact=True).last.check()
    act("claim", mission, "Request confirmation")

    role("BIRCH")
    nav("Transmissions")
    heading("Transmissions")
    expect(page.locator(".core-nav-count")).to_be_visible()
    inbox_item("Confirm a mission for ALDER")
    capture("confirmation")
    act("answerClaim", name="Dispute report")
    role("Independent adjudicator")
    heading("Adjudication")
    page.locator('[data-core="reviewSelect"]').first.click()
    page.locator('form[data-core-form="decideClaim"] textarea[name="reason"]').fill("Synthetic independent browser review")
    capture("independent-adjudication")
    act("decideClaim", name="Approve accomplishment")
    role("CEDAR")
    nav("Transmissions")
    # The independent adjudicator already resolved the disputed claim.

    role("ALDER")
    heading("Operation")
    expect(page.locator(".v3-mission")).to_have_count(6)
    nav("Personnel")
    page.locator(".person-row").filter(has_text="BIRCH").get_by_role("button", name="Raise suspicion", exact=True).click()
    page.locator('form[data-core-form="suspect"]:visible').get_by_label("Interaction reference").fill("Synthetic browser interaction")
    act("suspect", page.get_by_role("dialog"), "Send suspicion")
    role("BIRCH")
    nav("Transmissions")
    inbox_item("Suspicion from ALDER")
    act("answerSuspicion", name="No, I wasn’t")

    role("BIRCH")
    nav("Command Centre")
    heading("Operation")
    open_detail("REASSIGN")
    capture("protocols")
    page.get_by_role("dialog").get_by_label("DOGWOOD", exact=True).check()
    act("asset", page.locator("#core-asset-REASSIGN"), "Deploy REASSIGN")
    role("DOGWOOD")
    nav("Transmissions")
    inbox_item("Replacement request from BIRCH")
    open_detail("Redirect with DIVERT")
    page.locator('form[data-core-form="respond"] select[name="target"]').select_option(label="CEDAR")
    act("respond", name="Confirm redirect")
    role("CEDAR")
    nav("Transmissions")
    inbox_item("Replacement request from DOGWOOD")
    open_detail("Block with COUNTER")
    act("respond", name="Block with COUNTER")

    nav("Command Centre")
    open_detail("DECOY")
    act("asset", page.locator("#core-asset-DECOY"), "Arm DECOY")
    role("ELM")
    nav("Command Centre")
    open_detail("RECON")
    page.get_by_role("dialog").get_by_label("CEDAR", exact=True).check()
    act("asset", page.locator("#core-asset-RECON"), "Deploy RECON")
    role("BIRCH")
    nav("Command Centre")
    open_detail("RECON")
    page.get_by_role("dialog").get_by_label("ELM", exact=True).check()
    act("asset", page.locator("#core-asset-RECON"), "Deploy RECON")
    role("ELM")
    nav("Command Centre")
    open_detail("TRACE")
    act("asset", page.locator("#core-asset-TRACE"), "Use TRACE")
    expect(page.get_by_role("dialog")).to_contain_text("investigator")
    page.keyboard.press("Escape")
    nav("Archive")
    page.locator('[data-core="archiveItem"]').filter(has_text="TRACE result").click()
    expect(page.locator("#v3-archive-reader")).to_contain_text("investigator")
    bookmark = page.locator("#v3-archive-reader [data-core='archivePin']")
    expect(bookmark).to_have_attribute("aria-pressed", "false")
    bookmark.click()
    expect(page.locator("#v3-archive-reader [data-core='archivePin']")).to_have_attribute("aria-pressed", "true")
    expect(page.locator(".v3-collection-item[data-pinned='true']")).to_have_count(1)
    page.locator("#v3-archive-type").select_option("Pinned")
    expect(page.locator(".v3-collection-item:visible")).to_have_count(1)
    capture("intelligence")
    page.locator('[data-core="archiveLayout"][data-value="grid"]').click()
    grid_item = page.locator('[data-core="archiveItem"]').filter(has_text="TRACE result")
    grid_item.click()
    expect(page.locator("#v3-archive-list")).to_have_count(0)
    expect(page.locator("#v3-archive-reader")).to_contain_text("investigator")
    expect(button("← All records")).to_be_visible()
    capture("archive-grid-detail")
    button("← All records").click()
    expect(page.locator("#v3-archive-list")).to_be_visible()
    expect(grid_item).to_be_visible()
    expect(page.locator("#v3-archive-type")).to_have_value("Pinned")
    expect(page.locator(".v3-collection-item:visible")).to_have_count(1)
    capture("archive-grid-intelligence")
    page.locator("#v3-archive-type").select_option("")
    page.locator('[data-core="archiveLayout"][data-value="list"]').click()
    capture("archive-list-intelligence")

    role("DOGWOOD")
    nav("Command Centre")
    open_detail("REDEPLOY")
    page.locator('dialog input[name="slot"]').first.check()
    act("asset", page.get_by_role("dialog"), "Replace mission")
    nav("Command Centre")
    page.locator(".v3-mission-open").filter(has_text="Active").first.click()
    page.keyboard.press("Escape")

    nav("Playtest guide")
    button("Open ALDER’s resupply sign-up").click()
    button("Register for allocation").click()
    capture("resupply-ranking")
    page.get_by_text("Take part in this supply round", exact=True).click()
    act("resupply", name="Save resupply choice")
    nav("Playtest guide")
    open_detail("Advance to resupply")
    act("advanceTestClock", name="Advance to resupply")
    button("View ALDER’s resupply outcome").click()
    expect(page.get_by_text("Received", exact=False)).to_be_visible()

    if width == 1366:
        nav("Playtest guide")
        open_detail("Advance to scheduled close")
        act("advanceTestClock", name="Advance to scheduled close")
    else:
        role("Test Mission Control")
        open_detail("Manage operation")
        open_detail("Open final verification")
        page.get_by_label("Reason for conclusion").fill("Synthetic early conclusion")
        act("conclude", name="Open final verification")
        nav("Playtest guide")
    button("Open ALDER’s check-in").click()
    capture("final-verification")
    expect(page.get_by_role("navigation").get_by_role("button", name="Protocols", exact=True)).to_have_count(0)
    open_detail("Check in")
    act("checkIn", name="Check in")
    nav("Playtest guide")
    open_detail("Advance to verification deadline")
    act("advanceTestClock", name="Advance to verification deadline")
    button("View the player archive").click()
    capture("debrief")
    nav("Help & Protocols")
    capture("field-guide-concluded")
    role("Test Mission Control")
    open_detail("Archive operation")
    act("archive", name="Archive operation")
    nav("Playtest guide")
    open_detail("Start a fresh rehearsal")
    act("freshPractice", name="Start a fresh rehearsal")
    expect(button("Join operation", page.locator("main"))).to_be_visible()
    page.locator('[data-core="testControls"]').click()
    capture("rehearsal-controls")
    button("Exit playtest").click()
    expect(page.get_by_role("navigation")).to_be_visible()
    assert not errors, errors
    page.close()
    print(f"{width} × {height}: identification, enrolment, all seven protocols, confirmation, suspicion, resupply, lifecycle and fresh rehearsal passed.")


def main():
    code = secrets.token_hex(24)
    local_data = tempfile.TemporaryDirectory(prefix="dco-browser-")
    environment = dict(os.environ, DCO_DEV_ACCESS_CODE=code, DCO_DEV_PORT=PORT, DCO_DEV_DATA_DIR=local_data.name)
    with subprocess.Popen(["node", "scripts/dev.mjs"], cwd=ROOT, env=environment) as server:
        try:
            for attempt in range(50):
                try:
                    with urlopen(ORIGIN, timeout=1) as response:
                        if response.status == 200:
                            break
                except OSError:
                    time.sleep(0.1)
            else:
                raise RuntimeError("The isolated Worker server could not start")
            with sync_playwright() as driver:
                binary = os.environ.get("DCO_BROWSER_BIN")
                browser = driver.chromium.launch(**({"executable_path": binary} if binary else {}))
                for width, height in [(1366, 768), (1024, 720)]:
                    exercise(browser, code, width, height)
        finally:
            server.terminate()
            server.wait()
            local_data.cleanup()


if __name__ == "__main__":
    main()
