const agendamentos = [
  { horario: "09:00", cliente: "Carlos Silva", servico: "Corte Degradê" },
  { horario: "10:00", cliente: "Marcos Paulo", servico: "Corte + Barba" },
  { horario: "11:30", cliente: "João Pedro", servico: "Platinado" }
];


const caixaPrincipal = document.getElementById("areaDosCartoes");

let todosOsCartoes = "";

for (let i = 0; i < agendamentos.length; i++) {
  let item = agendamentos[i];

  todosOsCartoes = todosOsCartoes + `
    <div class="card mb-3 border bg-light">
      <div class="card-body d-flex flex-row align-items-center justify-content-between">
        <div>
          <span class="fs-4 fw-bold text-primary">${item.horario}</span>
          <span class="ms-3 fw-bold">${item.cliente}</span>
          <span class="ms-3 text-secondary fst-italic">${item.servico}</span>
        </div>
      </div>
    </div>
  `;
}

caixaPrincipal.innerHTML = todosOsCartoes;