const API_BASE = "http://localhost:4100/api";

const stateLabel = {
  available: "可预约",
  occupied: "已占用",
  maintenance: "维护中",
  pending: "待审批",
  approved: "已通过",
  rejected: "已驳回",
  cancelled: "已取消",
  reported: "已报修",
  processing: "处理中",
  done: "已完成",
  normal: "普通",
  important: "重要",
  urgent: "紧急"
};

let berths = [];
let toastTimer = null;
let currentView = "card";

function $(selector) {
  return document.querySelector(selector);
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.message || "请求失败");
  }
  return data;
}

function tag(status) {
  return `<span class="tag ${status}">${stateLabel[status] || status}</span>`;
}

function renderSummary(summary) {
  $("#berthTotal").textContent = summary.berthTotal;
  $("#available").textContent = summary.available;
  $("#pendingReservations").textContent = summary.pendingReservations;
  $("#activeMaintenance").textContent = summary.activeMaintenance;
}

function renderBerthPlan(items) {
  const eastBerths = items.filter((item) => item.zone === "东岸码头").sort((a, b) => a.name.localeCompare(b.name));
  const westBerths = items.filter((item) => item.zone === "西湾游轮区").sort((a, b) => a.name.localeCompare(b.name));

  const renderBerthCell = (item) => `
    <div class="plan-berth ${item.status}" data-id="${item.id}">
      <div class="plan-berth-name">${item.name}</div>
      <div class="plan-berth-status">${stateLabel[item.status] || item.status}</div>
      <div class="plan-berth-tooltip">
        <div><strong>限长：</strong>${item.lengthLimit}m</div>
        <div><strong>水深：</strong>${item.depth}m</div>
        <div><strong>岸电：</strong>${item.power}</div>
        <div><strong>供水：</strong>${item.water ? "可用" : "无"}</div>
        ${item.remark ? `<div><strong>备注：</strong>${item.remark}</div>` : ""}
      </div>
    </div>
  `;

  $("#eastBerths").innerHTML = eastBerths.map(renderBerthCell).join("");
  $("#westBerths").innerHTML = westBerths.map(renderBerthCell).join("");
}

function switchView(view) {
  currentView = view;
  document.querySelectorAll(".toggle-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === view);
  });
  $("#berthGrid").classList.toggle("hidden", view !== "card");
  $("#berthPlan").classList.toggle("hidden", view !== "plan");
}

function renderBerths(items) {
  berths = items;
  $("#berthHint").textContent = `${items.length} 个泊位`;
  $("#berthGrid").innerHTML = items
    .map(
      (item) => `
        <article class="berth-card">
          <header>
            <h3>${item.name}</h3>
            ${tag(item.status)}
          </header>
          <p>${item.zone} / 限长 ${item.lengthLimit}m / 水深 ${item.depth}m</p>
          <p>岸电：${item.power}，${item.water ? "供水可用" : "无供水"}</p>
          <p>${item.remark || ""}</p>
        </article>
      `
    )
    .join("");

  renderBerthPlan(items);

  const options = items
    .map((item) => `<option value="${item.id}">${item.name}（${stateLabel[item.status]}）</option>`)
    .join("");
  document.querySelectorAll('select[name="berthId"]').forEach((select) => {
    const current = select.value;
    select.innerHTML = options;
    if (current) {
      select.value = current;
    }
  });
}

function renderReservations(items) {
  $("#reservationList").innerHTML =
    items
      .map(
        (item) => `
          <article class="record">
            <header>
              <strong>${item.vesselName} / ${item.berthName}</strong>
              ${tag(item.status)}
            </header>
            <p>${item.vesselType}，${item.ownerName} ${item.phone}</p>
            <p>${item.startDate} 至 ${item.endDate}；${item.serviceNeeds || "无额外服务需求"}</p>
            <div class="actions">
              <button class="small-action" data-reservation="${item.id}" data-status="approved">通过</button>
              <button class="small-action secondary" data-reservation="${item.id}" data-status="rejected">驳回</button>
              <button class="small-action danger" data-reservation="${item.id}" data-status="cancelled">取消</button>
            </div>
          </article>
        `
      )
      .join("") || '<p class="empty">暂无预约记录</p>';
}

function renderMaintenance(items) {
  $("#maintenanceList").innerHTML =
    items
      .map(
        (item) => `
          <article class="record">
            <header>
              <strong>${item.title} / ${item.berthName}</strong>
              ${tag(item.status)}
            </header>
            <p>${tag(item.level)} ${item.reporter} 上报，处理人：${item.handler || "未指定"}</p>
            <p>${item.description}</p>
            <div class="actions">
              <button class="small-action" data-maintenance="${item.id}" data-status="processing">处理中</button>
              <button class="small-action secondary" data-maintenance="${item.id}" data-status="done">完成</button>
            </div>
          </article>
        `
      )
      .join("") || '<p class="empty">暂无维护工单</p>';
}

async function loadData() {
  const [summary, berthItems, reservations, maintenance] = await Promise.all([
    request("/summary"),
    request("/berths"),
    request("/reservations"),
    request("/maintenance")
  ]);
  renderSummary(summary);
  renderBerths(berthItems);
  renderReservations(reservations);
  renderMaintenance(maintenance);
}

function formDataToObject(form) {
  return Object.fromEntries(new FormData(form).entries());
}

async function submitReservation(event) {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    await request("/reservations", {
      method: "POST",
      body: JSON.stringify(formDataToObject(form))
    });
    form.reset();
    await loadData();
    showToast("预约已提交");
  } catch (error) {
    showToast(error.message);
  }
}

async function submitMaintenance(event) {
  event.preventDefault();
  const form = event.currentTarget;
  try {
    await request("/maintenance", {
      method: "POST",
      body: JSON.stringify(formDataToObject(form))
    });
    form.reset();
    await loadData();
    showToast("维护单已提交");
  } catch (error) {
    showToast(error.message);
  }
}

async function handleListAction(event) {
  const reservationId = event.target.dataset.reservation;
  const maintenanceId = event.target.dataset.maintenance;
  const status = event.target.dataset.status;
  if (!status) {
    return;
  }

  try {
    if (reservationId) {
      await request(`/reservations/${encodeURIComponent(reservationId)}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      showToast("预约状态已更新");
    }
    if (maintenanceId) {
      await request(`/maintenance/${encodeURIComponent(maintenanceId)}`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      showToast("维护状态已更新");
    }
    await loadData();
  } catch (error) {
    showToast(error.message);
  }
}

function setDefaultDates() {
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  const format = (date) => date.toISOString().slice(0, 10);
  document.querySelector('[name="startDate"]').value = format(today);
  document.querySelector('[name="endDate"]').value = format(tomorrow);
}

document.addEventListener("DOMContentLoaded", async () => {
  $("#reservationForm").addEventListener("submit", submitReservation);
  $("#maintenanceForm").addEventListener("submit", submitMaintenance);
  $("#reservationList").addEventListener("click", handleListAction);
  $("#maintenanceList").addEventListener("click", handleListAction);
  $("#refreshBtn").addEventListener("click", () => loadData().then(() => showToast("数据已刷新")));

  document.querySelectorAll(".toggle-btn").forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  setDefaultDates();

  try {
    await loadData();
  } catch (error) {
    showToast(`无法连接后端：${error.message}`);
  }
});
