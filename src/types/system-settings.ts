import { Base } from "@app-types/base";

export interface SystemSettings extends Base {
    client_id: string;
    groq_api_key: string;
    groq_model_name: string;
    huggingface_api_key: string;
}