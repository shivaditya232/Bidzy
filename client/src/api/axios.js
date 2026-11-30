import axios from 'axios'
import { API_URL } from './config'
import { wake } from './wake'

const api=axios.create({
    baseURL:`${API_URL}/api`
});
api.interceptors.request.use((config)=>{
    // tell the wake-up tracker a request started (it ends in the response interceptor below)
    config.wakeDone=wake.track();
    const token = localStorage.getItem('token');
    if(token){
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response)=>{ response.config.wakeDone?.(); return response; },
    (error)=>{ error.config?.wakeDone?.(); return Promise.reject(error); }
);

// the server always replies {message:'...'} on errors. use this in catch blocks to show it.
export const errorMessage=(err)=>err?.response?.data?.message||'Something went wrong';

export default api;