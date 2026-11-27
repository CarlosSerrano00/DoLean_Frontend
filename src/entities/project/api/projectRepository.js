import { readJSON, writeJSON } from "../../../shared/lib/storage/jsonStorage";
import { request } from "../../../shared/api/httpClient";
import { seedProjects } from "../model/constants";
import { mapProjectResponse } from "./projectMapper";

const PROJECTS_KEY = "dolean_projects";
const PROJECTS_PATH = "api/v1/projects";

export const projectRepository = {
  getAll() {
    return readJSON(PROJECTS_KEY, seedProjects);
  },
  saveAll(projects) {
    writeJSON(PROJECTS_KEY, projects);
  },
  async list(accessToken) {
    const response = await request(`${PROJECTS_PATH}?limit=100`, { accessToken });
    return response.items.map(mapProjectResponse);
  },
  async get(accessToken, projectId) {
    const project = await request(`${PROJECTS_PATH}/${encodeURIComponent(projectId)}`, { accessToken });
    return mapProjectResponse(project);
  },
  async create(accessToken, payload) {
    const project = await request(PROJECTS_PATH, {
      method: "POST",
      accessToken,
      body: JSON.stringify(payload)
    });
    return mapProjectResponse(project);
  },
  async update(accessToken, projectId, payload) {
    const project = await request(`${PROJECTS_PATH}/${encodeURIComponent(projectId)}`, {
      method: "PATCH",
      accessToken,
      body: JSON.stringify(payload)
    });
    return mapProjectResponse(project);
  },
  remove(accessToken, projectId) {
    return request(`${PROJECTS_PATH}/${encodeURIComponent(projectId)}`, {
      method: "DELETE",
      accessToken
    });
  }
};
