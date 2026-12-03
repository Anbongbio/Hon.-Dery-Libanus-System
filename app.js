(function () {
  "use strict";

  var REGISTRATION_LIMIT = 80;
  var BATCH_ONE_LIMIT = 40;
  var BIRDS_PER_PERSON = 5;
  var STATION_MINIMUM = 3;
  var STATION_TOTAL = 9;
  var DEFAULT_POSITIONS = [
    "Chairman",
    "Vice Chairman",
    "Secretary",
    "Assistant Secretary",
    "Treasurer",
    "Organizer",
    "Youth Organizer",
    "Women's Organizer",
    "Communications Officer"
  ];
  var state = {
    stations: [],
    positions: DEFAULT_POSITIONS.slice(),
    registrationCount: 0,
    batchCounts: [0, 0, 0],
    registrationOpen: false,
    registrations: [],
    eligiblePhones: []
  };
  var client = null;
  var adminActive = false;
  var toastTimer;

  function byId(id) {
    return document.getElementById(id);
  }

  function showToast(message) {
    var toast = byId("toast");
    toast.textContent = message;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.hidden = true; }, 3200);
  }

  function setStatus(id, message, success) {
    var status = byId(id);
    status.className = "status" + (success ? " success" : "");
    status.textContent = message;
  }

  function setAdminMessage(message, success) {
    var notice = byId("admin-message");
    notice.hidden = !message;
    notice.className = "notice" + (success ? " success-notice" : "");
    notice.textContent = message;
  }

  function defaultStations() {
    return [
      "Boo Primary",
      "Domwine Market",
      "Lyssah",
      "Tolonbole",
      "Koh-Guori",
      "Domwine Primary",
      "Boo-Naayir",
      "Domwine JHS",
      "Baazing"
    ];
  }

  function fillSelect(id, choices, placeholder, stationValues) {
    var select = byId(id);
    var selectedValue = select.value;
    select.replaceChildren();
    var firstOption = document.createElement("option");
    firstOption.value = "";
    firstOption.textContent = placeholder;
    select.appendChild(firstOption);
    choices.forEach(function (choice, index) {
      var option = document.createElement("option");
      option.value = stationValues ? String(index) : choice;
      option.textContent = choice;
      select.appendChild(option);
    });
    select.value = choices.some(function (choice, index) {
      return (stationValues ? String(index) : choice) === selectedValue;
    }) ? selectedValue : "";
  }

  function renderRegistrationOptions() {
    fillSelect("member-station", state.stations, "Select your polling station", true);
    fillSelect("member-position", state.positions, "Select your position", false);
  }

  function normalizedPhone(phone) {
    return String(phone || "").replace(/\D/g, "");
  }

  function countsByBatch(registrations) {
    var counts = [0, 0, 0];
    registrations.forEach(function (record) {
      if (record.batchNumber >= 1 && record.batchNumber <= 3) {
        counts[record.batchNumber - 1] += 1;
      }
    });
    return counts;
  }

  function showPage(page) {
    document.querySelectorAll(".page").forEach(function (section) {
      section.classList.toggle("active", section.id === "page-" + page);
    });
    document.querySelectorAll(".nav button").forEach(function (button) {
      button.classList.toggle("active", button.dataset.page === page);
    });
    if (page === "admin" && adminActive) loadAdminData();
  }

  function renderRegistration() {
    var remaining = Math.max(0, REGISTRATION_LIMIT - state.registrationCount);
    var batchOneRemaining = Math.max(0, BATCH_ONE_LIMIT - state.batchCounts[0]);
    var laterBatchCount = state.batchCounts[1] + state.batchCounts[2];
    byId("registered-count").textContent = state.registrationCount;
    byId("batch1-places-left").textContent = batchOneRemaining;
    byId("future-batch-count").textContent = laterBatchCount;
    byId("registration-progress-label").textContent =
      state.registrationCount + " of " + REGISTRATION_LIMIT + " eligible members registered";
    byId("registration-progress").style.width =
      (state.registrationCount / REGISTRATION_LIMIT * 100) + "%";
    byId("register-button").disabled =
      !client || !state.registrationOpen || remaining === 0;
    byId("register-button").textContent = remaining === 0 ? "All eligible members registered" : "Submit registration";
  }

  function renderAdmin() {
    var batchCounts = countsByBatch(state.registrations);
    var total = state.registrations.length;
    byId("admin-registered").textContent = total;
    byId("admin-batch1").textContent = batchCounts[0];
    byId("admin-batch2").textContent = batchCounts[1];
    byId("admin-batch3").textContent = batchCounts[2];
    byId("admin-birds-current").textContent = batchCounts[0] * BIRDS_PER_PERSON;
    byId("admin-birds-future").textContent =
      (batchCounts[1] + batchCounts[2]) * BIRDS_PER_PERSON;
    byId("registration-toggle").textContent =
      state.registrationOpen ? "Pause registrations" : "Open registrations";

    var query = byId("report-search").value.trim().toLowerCase();
    var rows = byId("registration-rows");
    rows.replaceChildren();
    var filtered = state.registrations.filter(function (record) {
      var station = state.stations[record.stationIndex] || "";
      var batch = "batch " + record.batchNumber;
      return (record.name + " " + record.phone + " " + station + " " + batch)
        .concat(" ", record.positionName || "")
        .toLowerCase().indexOf(query) !== -1;
    });
    filtered.forEach(function (record) {
      var row = document.createElement("tr");
      [
        String(record.registrationNumber),
        record.name,
        record.phone,
        state.stations[record.stationIndex] || "",
        record.positionName || "Not recorded",
        "Batch " + record.batchNumber,
        String(BIRDS_PER_PERSON),
        new Date(record.registeredAt).toLocaleString()
      ].forEach(function (value) {
        var cell = document.createElement("td");
        cell.textContent = value;
        row.appendChild(cell);
      });
      rows.appendChild(row);
    });
    byId("report-empty").hidden = filtered.length !== 0;
    byId("report-count").textContent =
      filtered.length === state.registrations.length
        ? filtered.length + (filtered.length === 1 ? " registration" : " registrations")
        : filtered.length + " of " + state.registrations.length + " registrations";

    var stationReport = byId("station-report");
    stationReport.replaceChildren();
    state.stations.forEach(function (station, stationIndex) {
      var allAtStation = state.registrations.filter(function (record) {
        return record.stationIndex === stationIndex;
      });
      var batchOneAtStation = allAtStation.filter(function (record) {
        return record.batchNumber === 1;
      }).length;
      var line = document.createElement("div");
      line.className = "station-row";
      var name = document.createElement("span");
      name.className = "station-name";
      name.textContent = station;
      var count = document.createElement("span");
      count.className = "badge" + (batchOneAtStation < STATION_MINIMUM ? "" : " full");
      count.textContent = "Batch 1 " + batchOneAtStation + "/3 min · " + allAtStation.length + " total";
      line.appendChild(name);
      line.appendChild(count);
      stationReport.appendChild(line);
    });
    byId("allocation-summary").textContent =
      "Batch 1: " + batchCounts[0] + "/40 people · " + (batchCounts[0] * BIRDS_PER_PERSON) +
      "/200 current birds. Batches 2 and 3: " + (batchCounts[1] + batchCounts[2]) +
      " people · " + ((batchCounts[1] + batchCounts[2]) * BIRDS_PER_PERSON) +
      " birds planned for future stock.";
  }

  function applyPublicStatus(status) {
    if (!status || typeof status.registration_open !== "boolean" ||
        !Array.isArray(status.batch_counts) || status.batch_counts.length !== 3 ||
        !Array.isArray(status.stations) || status.stations.length !== STATION_TOTAL ||
        !Array.isArray(status.positions) || status.positions.length !== DEFAULT_POSITIONS.length) {
      throw new Error("The registration status response is invalid. Run the batches migration.");
    }
    state.stations = status.stations.map(function (station) { return station.name; });
    state.positions = status.positions;
    renderRegistrationOptions();
    state.registrationOpen = status.registration_open;
    state.registrationCount = Number(status.registered) || 0;
    state.batchCounts = status.batch_counts.map(function (count) {
      return Number(count) || 0;
    });
    renderRegistration();
  }

  async function refreshPublicData() {
    var notice = byId("backend-notice");
    if (!client) {
      byId("register-button").disabled = true;
      return;
    }
    byId("register-button").disabled = true;
    notice.hidden = true;
    try {
      var statusResult = await client.rpc("get_poultry_registration_status");
      if (statusResult.error) throw statusResult.error;
      applyPublicStatus(statusResult.data);
      if (state.registrationOpen) {
        notice.hidden = true;
      } else {
        notice.hidden = false;
        notice.textContent = "Registration is currently closed. Please check back after the coordinator opens it.";
      }
      renderRegistration();
    } catch (error) {
      notice.hidden = false;
      notice.textContent = "Registration service needs its batch update. Please contact the coordinator.";
      byId("register-button").disabled = true;
      showToast(error.message || "Could not connect to the registration service.");
    }
  }

  function registrationErrorMessage(error) {
    var message = error && error.message ? error.message : "";
    if (message.indexOf("PHONE_NOT_ELIGIBLE") !== -1) {
      return "This phone number is not on the eligible list. Please contact the coordinator.";
    }
    if (message.indexOf("PHONE_ALREADY_REGISTERED") !== -1) {
      return "This phone number already has a registration.";
    }
    if (message.indexOf("PHONE_STATION_MISMATCH") !== -1) {
      return "The selected polling station does not match this eligible phone number.";
    }
    if (message.indexOf("POSITION_ALREADY_TAKEN") !== -1) {
      return "That position has already been registered for this polling station.";
    }
    if (message.indexOf("REGISTRATION_CLOSED") !== -1) {
      return "Registration is currently closed. Please try again later.";
    }
    if (message.indexOf("INVALID_POSITION") !== -1) {
      return "Select one of the listed positions.";
    }
    if (message.indexOf("ROSTER_FULL") !== -1) return "All eligible members have registered.";
    if (message.indexOf("INVALID_PHONE") !== -1) return "Enter a valid phone number.";
    return "Could not submit your registration. Please try again.";
  }

  async function submitRegistration(event) {
    var form = event.currentTarget;
    event.preventDefault();
    setStatus("registration-status", "", false);
    var name = byId("member-name").value.trim();
    var phone = byId("member-phone").value.trim();
    var stationIndex = byId("member-station").value;
    var position = byId("member-position").value;
    if (!name || !phone || stationIndex === "" || !position) {
      setStatus("registration-status", "Enter your name, select your polling station and position, and provide your eligible phone number.", false);
      return;
    }
    if (normalizedPhone(phone).length < 7) {
      setStatus("registration-status", "Enter a valid phone number with at least 7 digits.", false);
      return;
    }

    var button = byId("register-button");
    button.disabled = true;
    button.textContent = "Submitting…";
    try {
      var result = await client.rpc("submit_poultry_registration", {
        p_name: name,
        p_phone: phone,
        p_station_index: Number(stationIndex),
        p_position: position
      });
      if (result.error) throw result.error;
      form.reset();
      await refreshPublicData();
      var batch = result.data.batch_number;
      var stationName = result.data.station_name;
      var batchMessage = batch === 1
        ? "You are in Batch 1 and allocated 5 birds."
        : "You are in Batch " + batch + "; 5 birds are planned when future stock is available.";
      setStatus(
        "registration-status",
        "Registration confirmed as number " + result.data.registration_number +
          " for " + stationName + " as " + position + ". " + batchMessage,
        true
      );
    } catch (error) {
      setStatus("registration-status", registrationErrorMessage(error), false);
      await refreshPublicData();
    } finally {
      renderRegistration();
    }
  }

  function clearAdminData() {
    adminActive = false;
    state.registrations = [];
    state.eligiblePhones = [];
    byId("admin-content").hidden = true;
    byId("admin-login").hidden = false;
    byId("registration-rows").replaceChildren();
    byId("station-report").replaceChildren();
    byId("station-names").value = "";
    byId("eligible-phones").value = "";
    byId("admin-registered").textContent = "0";
    byId("admin-batch1").textContent = "0";
    byId("admin-batch2").textContent = "0";
    byId("admin-batch3").textContent = "0";
    byId("admin-birds-current").textContent = "0";
    byId("admin-birds-future").textContent = "0";
  }

  async function loadAdminData() {
    if (!client || !adminActive) return;
    var [registrationResult, stationResult, phoneResult] = await Promise.all([
      client.from("registrations")
        .select("id,registration_number,batch_number,full_name,phone_digits,station_index,position_name,registered_at")
        .order("registration_number", { ascending: true })
        .limit(REGISTRATION_LIMIT),
      client.from("polling_stations")
        .select("station_index,name")
        .order("station_index"),
      client.from("eligible_phones")
        .select("phone_digits,station_index")
        .order("station_index")
        .order("phone_digits")
    ]);
    var error = registrationResult.error || stationResult.error || phoneResult.error;
    if (error) {
      clearAdminData();
      setAdminMessage("Could not load protected admin data. Check the Supabase batch migration.", false);
      showToast(error.message || "Admin data could not be loaded.");
      return;
    }
    state.stations = stationResult.data.map(function (station) { return station.name; });
    state.registrations = registrationResult.data.map(function (record) {
      return {
        id: record.id,
        registrationNumber: record.registration_number,
        batchNumber: record.batch_number,
        name: record.full_name,
        phone: record.phone_digits,
        stationIndex: record.station_index,
        positionName: record.position_name,
        registeredAt: record.registered_at
      };
    });
    state.eligiblePhones = phoneResult.data.length === REGISTRATION_LIMIT
      ? phoneResult.data.map(function (record) { return record.phone_digits; })
      : [];
    byId("station-names").value = state.stations.join("\n");
    byId("eligible-phones").value = state.eligiblePhones.join("\n");
    if (stationResult.data.length !== STATION_TOTAL || phoneResult.data.length !== REGISTRATION_LIMIT) {
      setAdminMessage(
        "The roster currently has " + phoneResult.data.length +
          " numbers. Replace it with all 80 eligible numbers, grouped by the 9 polling stations.",
        false
      );
    } else {
      setAdminMessage("", false);
    }
    adminActive = true;
    byId("admin-login").hidden = true;
    byId("admin-content").hidden = false;
    renderAdmin();
  }

  async function verifyAdmin() {
    if (!client) return;
    var result = await client.rpc("is_registration_admin");
    if (result.error || result.data !== true) {
      await client.auth.signOut();
      clearAdminData();
      byId("admin-login-status").textContent =
        "This account is not authorized for the admin dashboard.";
      return;
    }
    byId("admin-login-status").textContent = "";
    adminActive = true;
    await loadAdminData();
  }

  async function signIn(event) {
    event.preventDefault();
    var status = byId("admin-login-status");
    status.textContent = "";
    if (!client) {
      status.textContent = "Supabase is not configured. Follow SUPABASE_SETUP.md to enable admin sign-in.";
      return;
    }
    var button = byId("admin-login-button");
    button.disabled = true;
    try {
      var result = await client.auth.signInWithPassword({
        email: byId("admin-email").value.trim(),
        password: byId("admin-password").value
      });
      if (result.error) throw result.error;
      await verifyAdmin();
    } catch (error) {
      status.textContent = "Sign-in failed. Check your email and password.";
    } finally {
      button.disabled = false;
    }
  }

  async function signOut() {
    clearAdminData();
    byId("admin-login-status").textContent = "You have signed out.";
    if (client) {
      var result = await client.auth.signOut();
      if (result.error) showToast("Could not fully sign out. Close this browser tab and try again.");
    }
  }

  function validateStationNames(names) {
    return names.length === STATION_TOTAL &&
      names.every(function (name) { return name.length > 0; }) &&
      new Set(names.map(function (name) { return name.toLowerCase(); })).size === STATION_TOTAL;
  }

  async function saveStationNames() {
    var names = byId("station-names").value.split(/\r?\n/).map(function (name) {
      return name.trim();
    });
    if (!validateStationNames(names)) {
      setStatus("station-name-status", "Enter exactly 9 non-empty, unique polling station names, one per line.", false);
      return;
    }
    var result = await client.rpc("admin_replace_station_names", { p_names: names });
    if (result.error) {
      setStatus("station-name-status", "Could not save station names. Check your admin access and database setup.", false);
      showToast(result.error.message || "Could not save station names.");
      return;
    }
    state.stations = names;
    renderAdmin();
    setStatus("station-name-status", "Station names saved.", true);
  }

  async function saveEligiblePhones() {
    var phones = byId("eligible-phones").value.split(/\r?\n/).map(normalizedPhone);
    if (phones.length !== REGISTRATION_LIMIT ||
        phones.some(function (phone) { return phone.length < 7 || phone.length > 20; }) ||
        new Set(phones).size !== REGISTRATION_LIMIT) {
      setStatus(
        "eligible-phone-status",
        "Enter exactly 80 unique phone numbers, grouped 9, 9, 9, 9, 10, 9, 9, 9, 9 for the 9 stations.",
        false
      );
      return;
    }
    var result = await client.rpc("admin_replace_eligible_phones", { p_phones: phones });
    if (result.error) {
      setStatus("eligible-phone-status", "Could not save eligible numbers. Check your admin access and database setup.", false);
      showToast(result.error.message || "Could not save eligible numbers.");
      return;
    }
    state.eligiblePhones = phones;
    byId("eligible-phones").value = phones.join("\n");
    setStatus("eligible-phone-status", "Eligible roster saved for all 9 polling stations.", true);
    await loadAdminData();
  }

  async function toggleRegistration() {
    var open = !state.registrationOpen;
    var result = await client.rpc("admin_set_poultry_registration_open", { p_open: open });
    if (result.error) {
      showToast(open
        ? "Save the real 80-number roster and 9 station names before opening registrations."
        : "Could not pause registrations. Check your admin access.");
      return;
    }
    await refreshPublicData();
    renderAdmin();
    showToast(open ? "Registrations are now open." : "Registrations are paused.");
  }

  function csvCell(value) {
    return '"' + String(value).replace(/"/g, '""') + '"';
  }

  function exportCsv() {
    var lines = [[
      "Registration number", "Name", "Phone", "Polling station", "Position", "Batch",
      "Birds allocated or planned", "Registered at"
    ]];
    state.registrations.forEach(function (record) {
      lines.push([
        String(record.registrationNumber),
        record.name,
        record.phone,
        state.stations[record.stationIndex],
        record.positionName || "Not recorded",
        "Batch " + record.batchNumber,
        String(BIRDS_PER_PERSON),
        record.registeredAt
      ]);
    });
    var csv = "\uFEFF" + lines.map(function (line) {
      return line.map(csvCell).join(",");
    }).join("\r\n");
    var url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    var link = document.createElement("a");
    link.href = url;
    link.download = "lawra-poultry-batches.csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function initialize() {
    state.stations = defaultStations();
    renderRegistrationOptions();
    byId("register-button").disabled = true;
    var config = window.DERY_SUPABASE_CONFIG;
    var validConfig = config && typeof config.url === "string" && config.url.startsWith("https://") &&
      typeof config.anonKey === "string" && config.anonKey.length > 0;
    if (!validConfig || !window.supabase || !window.supabase.createClient) {
      byId("backend-notice").hidden = false;
      byId("backend-notice").textContent =
        "Secure registration is not configured yet. Follow SUPABASE_SETUP.md to connect the database.";
      setAdminMessage("Supabase is not configured. Follow SUPABASE_SETUP.md before using this system.", false);
      byId("admin-login-button").disabled = true;
      return;
    }

    client = window.supabase.createClient(config.url, config.anonKey);
    byId("backend-notice").hidden = true;
    byId("admin-login-button").disabled = false;
    refreshPublicData();
    client.auth.getSession().then(function (result) {
      if (result.data.session) verifyAdmin();
    }).catch(function () {
      setAdminMessage("Could not check the existing sign-in session. Please sign in again.", false);
    });
    client.auth.onAuthStateChange(function (event) {
      if (event === "SIGNED_OUT") {
        clearAdminData();
      } else if (event === "TOKEN_REFRESHED" && adminActive) {
        window.setTimeout(verifyAdmin, 0);
      }
    });
  }

  document.querySelectorAll(".nav button").forEach(function (button) {
    button.addEventListener("click", function () { showPage(button.dataset.page); });
  });
  byId("registration-form").addEventListener("submit", submitRegistration);
  byId("admin-login-form").addEventListener("submit", signIn);
  byId("admin-logout").addEventListener("click", signOut);
  byId("report-search").addEventListener("input", renderAdmin);
  byId("save-stations").addEventListener("click", saveStationNames);
  byId("save-eligible-phones").addEventListener("click", saveEligiblePhones);
  byId("registration-toggle").addEventListener("click", toggleRegistration);
  byId("export-button").addEventListener("click", exportCsv);

  initialize();
}());
