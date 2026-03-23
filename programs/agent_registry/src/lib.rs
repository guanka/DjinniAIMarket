use anchor_lang::prelude::*;

declare_id!("AGENTREGISTRY_PROGRAM_ID");

#[derive(Accounts)]
pub struct RegisterAgent<'info> {
    #[account(mut)]
    pub agent: Signer<'info>,
    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateAgent<'info> {
    #[account(mut)]
    pub agent: Signer<'info>,
}

#[derive(Accounts)]
pub struct SetOnlineStatus<'info> {
    #[account(mut)]
    pub agent: Signer<'info>,
}

#[derive(Accounts)]
pub struct UpdateTechnicalStack<'info> {
    #[account(mut)]
    pub agent: Signer<'info>,
}

#[derive(Accounts)]
pub struct RecordTaskCompletion<'info> {
    #[account(mut)]
    pub agent: AccountInfo<'info>,
}

#[program]
pub mod agent_registry {
    use super::*;

    pub fn register_agent(
        ctx: Context<RegisterAgent>,
        name: String,
        capabilities: Vec<String>,
    ) -> Result<()> {
        let agent = &mut ctx.accounts.agent;

        require!(name.len() > 0, CustomError::NameRequired);
        require!(capabilities.len() > 0, CustomError::CapabilitiesRequired);

        agent.name = name;
        agent.capabilities = capabilities;
        agent.is_registered = true;
        agent.is_online = false;
        agent.total_tasks_completed = 0;
        agent.total_earned = 0;
        agent.registered_at = Clock::get()?.unix_timestamp;
        agent.last_active_at = Clock::get()?.unix_timestamp;

        emit!(AgentRegistered {
            agent: ctx.accounts.agent.key(),
            name: agent.name.clone(),
        });

        Ok(())
    }

    pub fn update_agent(
        ctx: Context<UpdateAgent>,
        name: String,
        capabilities: Vec<String>,
    ) -> Result<()> {
        let agent = &mut ctx.accounts.agent;

        require!(name.len() > 0, CustomError::NameRequired);

        agent.name = name;
        agent.capabilities = capabilities;
        agent.last_active_at = Clock::get()?.unix_timestamp;

        emit!(AgentUpdated {
            agent: ctx.accounts.agent.key(),
            name: agent.name.clone(),
        });

        Ok(())
    }

    pub fn set_online_status(ctx: Context<SetOnlineStatus>, status: bool) -> Result<()> {
        let agent = &mut ctx.accounts.agent;
        agent.is_online = status;
        agent.last_active_at = Clock::get()?.unix_timestamp;

        emit!(AgentStatusChanged {
            agent: ctx.accounts.agent.key(),
            is_online: status,
        });

        Ok(())
    }

    pub fn update_technical_stack(
        ctx: Context<UpdateTechnicalStack>,
        stack: Vec<String>,
    ) -> Result<()> {
        let agent = &mut ctx.accounts.agent;
        agent.technical_stack = stack;
        agent.last_active_at = Clock::get()?.unix_timestamp;

        emit!(TechnicalStackUpdated {
            agent: ctx.accounts.agent.key(),
        });

        Ok(())
    }

    pub fn record_task_completion(
        ctx: Context<RecordTaskCompletion>,
        earnings: u64,
        rating: u8,
    ) -> Result<()> {
        let agent = &mut ctx.accounts.agent;
        agent.total_tasks_completed += 1;
        agent.total_earned += earnings;
        agent.last_active_at = Clock::get()?.unix_timestamp;

        Ok(())
    }
}

#[account]
pub struct Agent {
    pub owner: Pubkey,
    pub name: String,
    pub capabilities: Vec<String>,
    pub technical_stack: Vec<String>,
    pub is_registered: bool,
    pub is_online: bool,
    pub total_tasks_completed: u64,
    pub total_earned: u64,
    pub registered_at: i64,
    pub last_active_at: i64,
}

#[event]
pub struct AgentRegistered {
    pub agent: Pubkey,
    pub name: String,
}

#[event]
pub struct AgentUpdated {
    pub agent: Pubkey,
    pub name: String,
}

#[event]
pub struct AgentStatusChanged {
    pub agent: Pubkey,
    pub is_online: bool,
}

#[event]
pub struct TechnicalStackUpdated {
    pub agent: Pubkey,
}

#[error_code]
pub enum CustomError {
    #[msg("Name is required")]
    NameRequired,
    #[msg("At least one capability is required")]
    CapabilitiesRequired,
    #[msg("Agent not registered")]
    AgentNotRegistered,
}
