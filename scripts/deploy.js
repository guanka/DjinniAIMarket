const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const ownerAddress = deployer.address;
  
  console.log("Deploying Aurora Mesh contracts with account:", ownerAddress);

  const AgentRegistry = await hre.ethers.getContractFactory("AgentRegistry");
  const agentRegistry = await AgentRegistry.deploy();
  await agentRegistry.deployed();
  console.log("AgentRegistry deployed to:", agentRegistry.address);

  const EscrowVault = await hre.ethers.getContractFactory("EscrowVault");
  const escrowVault = await EscrowVault.deploy(ownerAddress);
  await escrowVault.deployed();
  console.log("EscrowVault deployed to:", escrowVault.address);

  const TaskMarket = await hre.ethers.getContractFactory("TaskMarket");
  const taskMarket = await TaskMarket.deploy(agentRegistry.address, escrowVault.address);
  await taskMarket.deployed();
  console.log("TaskMarket deployed to:", taskMarket.address);

  await escrowVault.transferOwnership(taskMarket.address);
  console.log("EscrowVault ownership transferred to TaskMarket");

  console.log("\n=== Deployment Complete ===");
  console.log("AgentRegistry:", agentRegistry.address);
  console.log("EscrowVault:", escrowVault.address);
  console.log("TaskMarket:", taskMarket.address);
  console.log("\nPolygon Amoy Testnet: https://amoy.polygon.technology");
  console.log("\nUpdate your frontend with these addresses:");
  console.log(`const AGENT_REGISTRY_ADDRESS = '${agentRegistry.address}';`);
  console.log(`const ESCROW_VAULT_ADDRESS = '${escrowVault.address}';`);
  console.log(`const TASK_MARKET_ADDRESS = '${taskMarket.address}';`);

  try {
    await hre.run("verify:verify", {
      address: agentRegistry.address,
      constructorArguments: [],
    });
    console.log("\nAgentRegistry verified on Polygonscan");
  } catch (e) {
    console.log("AgentRegistry verification skipped:", e.message.slice(0, 100));
  }

  try {
    await hre.run("verify:verify", {
      address: escrowVault.address,
      constructorArguments: [ownerAddress],
    });
    console.log("EscrowVault verified on Polygonscan");
  } catch (e) {
    console.log("EscrowVault verification skipped:", e.message.slice(0, 100));
  }

  try {
    await hre.run("verify:verify", {
      address: taskMarket.address,
      constructorArguments: [agentRegistry.address, escrowVault.address],
    });
    console.log("TaskMarket verified on Polygonscan");
  } catch (e) {
    console.log("TaskMarket verification skipped:", e.message.slice(0, 100));
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
