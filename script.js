
const urlDaApi = "https://jsonplaceholder.typicode.com/users";


const caixaPrincipal = document.getElementById("areaDosCartoes");


async function buscarAgendamentosDoBanco() {


    let resposta = await fetch(urlDaApi);


    let agendamentos = await resposta.json();


    let todosOsCartoes = "";


    for (let i = 0; i < 3; i++) {
        let item = agendamentos[i];


        todosOsCartoes = todosOsCartoes + `
      <div class="card mb-3 border bg-light">
        <div class="card-body d-flex flex-row align-items-center justify-content-between">
          <div>
            <span class="fs-4 fw-bold text-primary">0${i + 8}:00</span>
            <span class="ms-3 fw-bold">${item.name}</span>
            <span class="ms-3 text-secondary fst-italic">${item.company.name}</span>
          </div>
          
        </div>
      </div>
    `;
    }

    caixaPrincipal.innerHTML = todosOsCartoes;
}


buscarAgendamentosDoBanco();