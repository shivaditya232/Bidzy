// Form checks for sign-up, login and password reset. They mirror the server's rules (server/controllers/authController.js),
// so most mistakes are caught before a request is sent. The server still checks everything.
// Each returns an object of field -> message; empty object = no problems.

const EMAIL=/^[^\s@]+@[^\s@]+\.[^\s@]+$/
const MIN_PASSWORD=6
const MAX_NAME=60

const checkEmail=(email)=>{
    const value=typeof email==='string' ? email.trim() : ''
    if(!value){
        return 'Enter your email'
    }
    if(!EMAIL.test(value)){
        return "That doesn't look like an email"
    }
    return null
}

// a password being chosen: sign-up and reset
export const validateNewPassword=({password})=>{
    if(typeof password!=='string'||password.length===0){
        return {password:'Choose a password'}
    }
    if(password.length<MIN_PASSWORD){
        return {password:`Use at least ${MIN_PASSWORD} characters`}
    }
    return {}
}

// just an email: forgot password
export const validateEmail=({email})=>{
    const problem=checkEmail(email)
    return problem ? {email:problem} : {}
}

export const validateSignup=({name,email,password})=>{
    const errors={}
    const cleanName=typeof name==='string' ? name.trim() : ''
    if(!cleanName){
        errors.name='Enter your name'
    }
    else if(cleanName.length>MAX_NAME){
        errors.name=`Keep it under ${MAX_NAME} characters`
    }
    const emailProblem=checkEmail(email)
    if(emailProblem){
        errors.email=emailProblem
    }
    return {...errors,...validateNewPassword({password})}
}

export const validateLogin=({email,password})=>{
    const errors={}
    const emailProblem=checkEmail(email)
    if(emailProblem){
        errors.email=emailProblem
    }
    if(typeof password!=='string'||password.length===0){
        errors.password='Enter your password'
    }
    return errors
}

export const hasErrors=(errors)=>Object.keys(errors).length>0
