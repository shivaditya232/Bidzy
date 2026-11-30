import axios from 'axios'
import { API_URL } from './config'

const api=axios.create({
    baseURL:`${API_URL}/api`
});
api.interceptors.request.use((config)=>{
    const token = localStorage.getItem('token');
    if(token){
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

// the server always replies {message:'...'} on errors. use this in catch blocks to show it.
export const errorMessage=(err)=>err?.response?.data?.message||'Something went wrong';

export default api;