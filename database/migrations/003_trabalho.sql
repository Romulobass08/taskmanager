CREATE TABLE IF NOT EXISTS TblWorkspace (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nome VARCHAR(100) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS TblWorkspaceMembro (
  workspaceId INT UNSIGNED NOT NULL,
  usuarioId INT UNSIGNED NOT NULL,
  papel ENUM('proprietario','administrador','membro','visualizador') NOT NULL,
  PRIMARY KEY (workspaceId, usuarioId),
  KEY idx_membros_usuario (usuarioId, workspaceId),
  FOREIGN KEY (workspaceId) REFERENCES TblWorkspace(id),
  FOREIGN KEY (usuarioId) REFERENCES TblUsuario(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS TblProjeto (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspaceId INT UNSIGNED NOT NULL,
  nome VARCHAR(100) NOT NULL,
  descricao VARCHAR(1000) NOT NULL DEFAULT '',
  responsavelId INT UNSIGNED NULL,
  arquivado BOOLEAN NOT NULL DEFAULT FALSE,
  FOREIGN KEY (workspaceId) REFERENCES TblWorkspace(id),
  FOREIGN KEY (responsavelId) REFERENCES TblUsuario(id),
  KEY idx_projetos_workspace (workspaceId, arquivado, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS TblTarefa (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  projetoId INT UNSIGNED NOT NULL,
  titulo VARCHAR(150) NOT NULL,
  descricao VARCHAR(2000) NOT NULL DEFAULT '',
  responsavelId INT UNSIGNED NULL,
  prioridade ENUM('baixa','media','alta','urgente') NOT NULL DEFAULT 'media',
  status ENUM('backlog','fazer','andamento','revisao','concluido') NOT NULL DEFAULT 'backlog',
  ordem BIGINT UNSIGNED NOT NULL,
  versao INT UNSIGNED NOT NULL DEFAULT 1,
  prazo DATE NULL,
  criadaEm TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (projetoId) REFERENCES TblProjeto(id),
  FOREIGN KEY (responsavelId) REFERENCES TblUsuario(id),
  KEY idx_tarefa_coluna (projetoId, status, ordem, id),
  KEY idx_tarefa_responsavel (projetoId, responsavelId),
  KEY idx_tarefa_prazo (projetoId, prazo)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS TblComentario (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tarefaId INT UNSIGNED NOT NULL,
  autorId INT UNSIGNED NOT NULL,
  texto VARCHAR(1500) NOT NULL,
  criadoEm TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tarefaId) REFERENCES TblTarefa(id),
  FOREIGN KEY (autorId) REFERENCES TblUsuario(id),
  KEY idx_comentarios_tarefa (tarefaId, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS TblEtiqueta (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  workspaceId INT UNSIGNED NOT NULL,
  nome VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_etiqueta_workspace (workspaceId, nome),
  FOREIGN KEY (workspaceId) REFERENCES TblWorkspace(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS TblTarefaEtiqueta (
  tarefaId INT UNSIGNED NOT NULL,
  etiquetaId INT UNSIGNED NOT NULL,
  PRIMARY KEY (tarefaId, etiquetaId),
  FOREIGN KEY (tarefaId) REFERENCES TblTarefa(id),
  FOREIGN KEY (etiquetaId) REFERENCES TblEtiqueta(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS TblHistoricoTarefa (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tarefaId INT UNSIGNED NOT NULL,
  autorId INT UNSIGNED NOT NULL,
  acao VARCHAR(100) NOT NULL,
  criadoEm TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (tarefaId) REFERENCES TblTarefa(id),
  FOREIGN KEY (autorId) REFERENCES TblUsuario(id),
  KEY idx_historico_tarefa (tarefaId, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
